/** Credential-free provider defaults, shared by renderer and transport. */
export const DEEPSEEK_SAMPLE = Object.freeze({ endpoint: 'https://api.deepseek.com', model: 'deepseek-flash', options: { thinking: 'disabled' as const } });
/** 验证过的模型服务：地址和型号的组合见 ./model.ts。页面默认只允许连这几个来源。 */
export const VERIFIED_MODEL_ORIGINS: readonly string[] = Object.freeze([DEEPSEEK_SAMPLE.endpoint, 'https://api.commandcode.ai']);
