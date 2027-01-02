import { computed, ref, shallowRef } from "vue"
import { getWallets } from "@wallet-standard/app"
import type { Wallet, WalletAccount } from "@wallet-standard/base"
import * as anchor from "@anchor-lang/core"

const STORAGE_KEY = "m4a_wallet_name"
const SOLANA_CHAIN = "solana:mainnet"

export enum WalletReadyState
{
  Installed = "Installed",
  Loadable = "Loadable",
  NotDetected = "NotDetected"
}

export interface InHouseWalletAdapter
{
  name: string
  icon?: string
  readyState: WalletReadyState
  rawWallet: Wallet
  accounts: readonly WalletAccount[]
  connect: (options?: { silent?: boolean }) => Promise<WalletAccount | null>
  disconnect: () => Promise<void>
  signTransaction?: <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(tx: T) => Promise<T>
  signAllTransactions?: <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(txs: T[]) => Promise<T[]>
  signMessage?: (message: Uint8Array) => Promise<Uint8Array>
}

const adapters = shallowRef<InHouseWalletAdapter[]>([])
const selectedName = ref<string | null>(
  typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null
)
const activeAccount = shallowRef<WalletAccount | null>(null)
const connected = ref(false)
const connecting = ref(false)

var initialized = false
var manualDisconnect = false
var autoConnectAttempted = false
var autoConnectInFlight = false
var unsubEvents: (() => void) | null = null

function hasSolanaFeature(wallet: Wallet, feature: string): boolean
{
  return feature in wallet.features
}

function toAdapter(wallet: Wallet): InHouseWalletAdapter
{
  const supportsSignTx = hasSolanaFeature(wallet, "solana:signTransaction")
  const supportsSignAll = hasSolanaFeature(wallet, "solana:signAllTransactions")
  const supportsSignMsg = hasSolanaFeature(wallet, "solana:signMessage")

  const adapter: InHouseWalletAdapter =
  {
    name: wallet.name,
    icon: wallet.icon && wallet.icon.trim().length > 0 ? wallet.icon : undefined,
    readyState: WalletReadyState.Installed,
    rawWallet: wallet,
    accounts: wallet.accounts,

    async connect(options?: { silent?: boolean })
    {
      const connectFeature = wallet.features["standard:connect"] as
        | { connect: (input?: { silent?: boolean }) => Promise<{ accounts: readonly WalletAccount[] }> }
        | undefined
      if(!connectFeature)
        throw new Error(`${wallet.name} does not support standard:connect`)

      const res = await connectFeature.connect(options?.silent ? { silent: true } : undefined)
      const account = res.accounts[0] ?? wallet.accounts[0] ?? null
      adapter.accounts = res.accounts

      if(selectedName.value === wallet.name || !selectedName.value)
      {
        activeAccount.value = account
        connected.value = Boolean(account)
        if(account)
          subscribeEvents(wallet)
      }
      return account
    },

    async disconnect()
    {
      const disconnectFeature = wallet.features["standard:disconnect"] as
        | { disconnect: () => Promise<void> }
        | undefined
      if(disconnectFeature)
        await disconnectFeature.disconnect().catch(() => {})

      if(unsubEvents)
      {
        unsubEvents()
        unsubEvents = null
      }
      adapter.accounts = []
      activeAccount.value = null
      connected.value = false
    }
  }

  if(supportsSignTx)
  {
    adapter.signTransaction = async(tx) =>
    {
      const signFeature = wallet.features["solana:signTransaction"] as
      {
        signTransaction: (
          ...inputs: Array<
          {
            account: WalletAccount
            transaction: Uint8Array
            chain?: string
          }>
        ) => Promise<Array<{ signedTransaction: Uint8Array }>>
      }
      const account = activeAccount.value ?? wallet.accounts[0]
      if(!account)
        throw new Error("No connected wallet account")

      const serialized =
        tx instanceof anchor.web3.VersionedTransaction
          ? tx.serialize()
          : tx.serialize({ requireAllSignatures: false, verifySignatures: false })

      const [signed] = await signFeature.signTransaction(
      {
        account,
        transaction: serialized,
        chain: SOLANA_CHAIN
      })

      const bytes =
      signed.signedTransaction instanceof Uint8Array
        ? signed.signedTransaction
        : new Uint8Array(Object.values(signed.signedTransaction as any))

      if(bytes[0] === 0x81)
      {
        //Keep raw v1 wire bytes so AnchorProvider / v1 web3.js doesn't try to parse 0x81 as v0/legacy
        return Object.assign(tx as any, {
          __rawV1Bytes: bytes,
          serialize: () => bytes
        }) as typeof tx
      }

      return (
        tx instanceof anchor.web3.VersionedTransaction
          ? anchor.web3.VersionedTransaction.deserialize(bytes)
          : anchor.web3.Transaction.from(bytes)
      ) as typeof tx
    }
  }

  if(supportsSignAll)
  {
    adapter.signAllTransactions = async(txs) =>
    {
      const results = []
      for(var i = 0; i < txs.length; i++)
        results.push(await adapter.signTransaction!(txs[i]))
      return results
    }
  }

  if(supportsSignMsg)
  {
    adapter.signMessage = async(message) =>
    {
      const signMsgFeature = wallet.features["solana:signMessage"] as
      {
        signMessage: (
          ...inputs: Array<{ account: WalletAccount; message: Uint8Array }>
        ) => Promise<Array<{ signature: Uint8Array }>>
      }
      const account = activeAccount.value ?? wallet.accounts[0]
      if(!account)
        throw new Error("No connected wallet account")

      const [res] = await signMsgFeature.signMessage({ account, message })
      return res.signature
    }
  }

  return adapter
}

function subscribeEvents(wallet: Wallet)
{
  if(unsubEvents)
  {
    unsubEvents()
    unsubEvents = null
  }
  const eventsFeature = wallet.features["standard:events"] as
  {
    on: (
      event: "change",
      listener: (properties: { accounts?: readonly WalletAccount[] }) => void
    ) => () => void
  }
  | undefined

  if(!eventsFeature)
    return

  unsubEvents = eventsFeature.on("change", ({ accounts }) =>
  {
    if(!accounts || accounts.length === 0)
    {
      activeAccount.value = null
      connected.value = false
      return
    }
    if(manualDisconnect)
      return

    const currentAddr = activeAccount.value?.address
    const match = accounts.find((a) => a.address === currentAddr) ?? accounts[0]
    activeAccount.value = match
    connected.value = true
  })
}

function syncWallets()
{
  if(typeof window === "undefined")
    return

  const registry = getWallets()
  const solanaWallets = registry
    .get()
    .filter((w) => w.chains.some((c) => c.startsWith("solana:")))

  // Deduplicate by name in case a wallet registers multiple entries
  const byName = new Map<string, InHouseWalletAdapter>()
  for(var i = 0; i < solanaWallets.length; i++)
  {
    const w = solanaWallets[i]
    if(!byName.has(w.name))
      byName.set(w.name, toAdapter(w))
  }
  adapters.value = Array.from(byName.values())

  // Re-attach active account if already authorized silently
  if(!manualDisconnect && selectedName.value && !activeAccount.value)
  {
    const match = adapters.value.find((a) => a.name === selectedName.value)
    if(match)
    {
      if(match.rawWallet.accounts.length > 0)
      {
        activeAccount.value = match.rawWallet.accounts[0]
        connected.value = true
        subscribeEvents(match.rawWallet)
      }
      else if(!autoConnectAttempted && !autoConnectInFlight)
      {
        autoConnectAttempted = true
        autoConnectInFlight = true
        connecting.value = true
        match.connect({ silent: true })
          .catch(() => {})
          .finally(() =>
          {
            autoConnectInFlight = false
            connecting.value = false
          })
      }
    }
  }
}

function ensureInitialized()
{
  if(initialized || typeof window === "undefined")
    return

  initialized = true

  syncWallets()
  const registry = getWallets()
  registry.on("register", syncWallets)
  registry.on("unregister", syncWallets)
}

export function useWallet()
{
  ensureInitialized()

  const wallet = computed(
    () => adapters.value.find((w) => w.name === selectedName.value) ?? null
  )

  const publicKey = computed<anchor.web3.PublicKey | null>(() =>
  {
    if(!connected.value || !activeAccount.value)
      return null

    try
    {
      return new anchor.web3.PublicKey(activeAccount.value.address)
    }
    catch
    {
      return null
    }
  })

  async function select(name: string | null)
  {
    manualDisconnect = false
    autoConnectAttempted = false

    if(unsubEvents)
    {
      unsubEvents()
      unsubEvents = null
    }

    // Clear previous wallet's account/connection state until the new wallet connects
    if(name !== selectedName.value)
    {
      activeAccount.value = null
      connected.value = false
    }

    selectedName.value = name
    if(typeof localStorage !== "undefined")
    {
      if(name)
        localStorage.setItem(STORAGE_KEY, name)
      else
        localStorage.removeItem(STORAGE_KEY)
    }
  }

  async function connect()
  {
    const targetWallet = wallet.value
    if(!targetWallet)
      return

    manualDisconnect = false
    autoConnectAttempted = false
    connecting.value = true
    connected.value = false
    activeAccount.value = null

    try
    {
      const account = await targetWallet.connect()
      if(selectedName.value === targetWallet.name)
      {
        activeAccount.value = account
        connected.value = Boolean(account)
      }
    }
    catch
    {
      if(selectedName.value === targetWallet.name)
      {
        activeAccount.value = null
        connected.value = false
      }
    }
    finally
    {
      connecting.value = false
    }
  }

  async function disconnect()
  {
    manualDisconnect = true
    autoConnectAttempted = false

    if(wallet.value)
      await wallet.value.disconnect()

    activeAccount.value = null
    connected.value = false
    selectedName.value = null

    if(typeof localStorage !== "undefined")
      localStorage.removeItem(STORAGE_KEY)
  }

  return {
    wallets: adapters,
    wallet,
    publicKey,
    connected,
    connecting,
    select,
    connect,
    disconnect,
    signTransaction: computed(() => wallet.value?.signTransaction),
    signAllTransactions: computed(() => wallet.value?.signAllTransactions),
    signMessage: computed(() => wallet.value?.signMessage)
  }
}