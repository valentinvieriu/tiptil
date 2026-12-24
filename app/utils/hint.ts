import { createTooltipController } from '@ui-sdk/vue/tooltip'

// One tooltip serves every hint on the page. A long list would otherwise mount
// hundreds of them. components/PageHint.vue connects a control to it, and
// layouts/default.vue shows it.
export const hint = createTooltipController<string>()
