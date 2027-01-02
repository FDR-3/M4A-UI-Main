import { computed, type Ref } from "vue"
import { useWallet } from "./useWallet"
import * as anchor from "@anchor-lang/core"

export interface AnchorWallet
{
  publicKey: anchor.web3.PublicKey
  signTransaction: <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(tx: T) => Promise<T>
  signAllTransactions: <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(txs: T[]) => Promise<T[]>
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

    if(!currentWallet.signTransaction)
      return undefined

    const signAllTransactions =
      currentWallet.signAllTransactions ??
      (async <T extends anchor.web3.Transaction | anchor.web3.VersionedTransaction>(txs: T[]): Promise<T[]> =>
      {
        const signed: T[] = []
        for(var i = 0; i < txs.length; i++)
          signed.push(await currentWallet.signTransaction!(txs[i]))
        return signed
      })

    return {
      publicKey: currentPublicKey,
      signTransaction: currentWallet.signTransaction,
      signAllTransactions
    }
  })
}