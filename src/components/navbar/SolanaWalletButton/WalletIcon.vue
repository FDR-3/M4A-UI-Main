<template>
  <i class="swv-button-icon">
    <img
      v-if="wallet"
      :src="wallet.icon"
      :alt="`${wallet.name} icon`"
    />
  </i>
</template>

<script lang="ts">
  import { defineComponent, PropType, toRefs } from "vue"
  import { InHouseWalletAdapter } from './useWallet'

  export default defineComponent({
    props: {
      wallet: Object as PropType<InHouseWalletAdapter>,
    },
    setup(props) {
      return toRefs(props)
    },
  })
</script>

<style scoped>
  .swv-button-icon
  {
    min-width: 24px !important
  }
</style>



