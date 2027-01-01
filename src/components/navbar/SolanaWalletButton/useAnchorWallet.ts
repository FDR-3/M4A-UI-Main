import { computed, type Ref } from "vue"
import type { PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js"
import { useWallet } from "./useWallet"

export interface AnchorWallet
{
  publicKey: PublicKey
  signTransaction: <T extends Transaction | VersionedTransaction>(tx: T) => Promise<T>
  signAllTransactions: <T extends Transaction | VersionedTransaction>(txs: T[]) => Promise<T[]>
}

export function useAnchorWallet(): Ref<AnchorWallet | undefined>
{
  const { publicKey, connected, wallet } = useWallet()

  return computed<AnchorWallet | undefined>(() =>
  {
    const currentWallet = wallet.value
    const currentPublicKey = publicKey.value

    if(!connected.value || !currentWallet || !currentPublicKey)
      return undefined

    if(!currentWallet.signTransaction || !currentWallet.signAllTransactions)
      return undefined

    return {
      publicKey: currentPublicKey,
      signTransaction: currentWallet.signTransaction,
      signAllTransactions: currentWallet.signAllTransactions
    }
  })
}