declare module 'rtlcss' {
  import type { PluginCreator } from 'postcss';

  const rtlcss: PluginCreator<object>;

  export default rtlcss;
}
