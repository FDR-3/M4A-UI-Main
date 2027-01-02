<script lang="ts">
  import { reactive } from 'vue'
  import { SYSTEM_PROGRAM_ADDRESS_STRING } from '/src/assets/globalStates/AnchorPrograms.vue'
  import * as anchor from "@anchor-lang/core"

  export const connectedWallet = reactive(
  {
    publicKey: new anchor.web3.PublicKey(SYSTEM_PROGRAM_ADDRESS_STRING),
    addressString: SYSTEM_PROGRAM_ADDRESS_STRING,
    isConnected: false,
    isChatAccountReady: false,
    hasHadCustomName: false,
    isSubmitterAccountReady: false,
    isProcessorAccountReady: false,
    isProcessorAccountActive: false,
    isProcessorAccountSuperAdmin: false,
    isProcessorWorkingAClaim: false,
    submitterAddressOfClaimBeingProcessed: "",
    tokenBalanceMap: new Map<number, string>(), //Balances in the user's wallet
    selectedLendingUserAccountIndex: 0,
    hasLendingAccount: false,
    isTempPriceAccountAlive: false
  })

  export default connectedWallet
</script>