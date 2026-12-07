// DS components the plugin swaps in (Modal, Dropdown, Tabs bar, Radio and Checkbox are not: their content is free-form, so they stay plain frames).
// `fit`: only swap when the variant's height matches the page within 2px; `fitW`: and its width within that many px. `off`: variant properties that default to No/False unless the page shows them. `stretchH`: resize to the page's height too. `keys` = published component-set keys in the HOT Design System library, first that imports wins.
// `stretch`: resize the instance to the prototype's width. Keys found via search_design_system (see PLAN.md); check variant names with the first real import (the plugin's log lists what it could not match).
export const COMPONENTS = {
  Button: { keys: ['e5e58c72c29ffa2765057245a00af4e4fd704c56'], fit: true },
  Input: { keys: ['656a14985e714b20bb14b756e4a10d8008cc932e', 'e3b0fcde0c30f30bf522436cdf82e53fdaddf5f3'], stretch: true },
  Textarea: { keys: ['de28e641e396a96d9d87fa54fd52e3f32eb6fb68'], stretch: true, fieldH: true },
  TabOutlined: { dflt: true, keys: ['46d3ad986ae8fb4f264e606e1b976643b1d8705c'], fit: true, fitW: 8 }, // "Tab1 states"
  TabFilled: { dflt: true, keys: ['76b753f6be11bfa53928590daf171b6d86918554'], fit: true, fitW: 8 }, // "Tab2 States"
  Switch: { keys: ['ecea36dce4e2ed086adb04634c4b8b0ff75f5887'], fit: true },
  Tooltip: { keys: ['b1b40d3559c9217f87004a3f1c4d8fbb47339bf5'], single: true },
  Tag: { keys: ['bdc97a24f496dc0a0107f27492724f04fff79c12'], fit: true, fitW: 8, off: ['close', 'stroke'] },
  Avatar: { keys: ['d2caf608f8f259e3a11fe7de4eb8739bcea136d1'], fit: true },
  Icon: { keys: ['5a3f1fc669ed15fedbf65f4698c0b393ea0e736d'] },
}
