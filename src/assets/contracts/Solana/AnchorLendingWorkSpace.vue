<script lang="ts">
  import * as anchor from "@anchor-lang/core"
  import { computed, shallowRef, ref } from "vue"
  import { useAnchorWallet } from '/src/components/navbar/SolanaWalletButton/useAnchorWallet.ts'
  import { AnchorProvider, Program } from "@anchor-lang/core"
  import idl1 from "/src/assets/contracts/Solana/LendingProtocol.json"
  import idl2 from "/src/assets/contracts/Solana/LendingProtocol2.json"
  import { LendingProtocol } from "./lending.ts"//including the type doesn't seem to help with auto complete/IDE suggestions when programing in the front end, not sure how to fix that
  import { DEV_MODE } from '/src/assets/globalStates/EnvironmentSettings.ts'
  import { isProduction } from '/src/assets/helperFunctions/browserHelper.ts'

  const preflightCommitment = "processed"
  const commitment = "confirmed"
  var workspace: any = null

  export const useLendingWorkspace = () => workspace

  const rpcSetting = localStorage.getItem("rpcSetting") || ""
  const customRPCEndPoint = localStorage.getItem("customRPCEndPoint") || ""
  const rpcUrl = ref("")

  if(rpcSetting == "Custom")
  {
    if(customRPCEndPoint != "")
      rpcUrl.value = customRPCEndPoint
    else
      rpcUrl.value = "https://m4a.io/MainNetProxy"
  }
  else
    rpcUrl.value = DEV_MODE ? "https://api.testnet.solana.com" : "https://m4a.io/MainNetProxy"


  const connection = shallowRef(new anchor.web3.Connection(rpcUrl.value, preflightCommitment))
  export const updateRpcEndpoint = (newUrl: string) =>
  {
    rpcUrl.value = newUrl
    connection.value = new anchor.web3.Connection(newUrl, preflightCommitment)
  }

  export const initLendingWorkspace = (contractVersion: number) =>
  { 
    const wallet = useAnchorWallet()

    const provider = computed
    (
      () =>
        new AnchorProvider(connection.value, wallet.value,
        {
          preflightCommitment
        },
      )
    )

    var idlToUse: any

    if(contractVersion == 0)
      idlToUse = idl1
    if(contractVersion == 1)
      idlToUse = idl2

    var lendingProgram = computed(() => new Program(idlToUse, provider.value) as Program<LendingProtocol>) 

    workspace =
    {
      wallet,
      connection,
      provider,
      lendingProgram,
    }
  }

  export default useLendingWorkspace
</script>