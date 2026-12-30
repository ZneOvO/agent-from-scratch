/**
 * 来信的字。右边引导、运行结果（连“放大看”）、完成弹窗都用它。
 * 第四关信开头的查阅要求写在摘要上，详细格式收在信下面，点开看全文，一项一行照原样换行。没有这段的信、学习者自己写的信照原样。
 * 只管显示，交给模型的还是整封原文。label 是前面那句“来信”“您的信”，引导里不写。
 */
export function GuestLetterText({ label, text, format }: { label?: string; text: string; format?: string | undefined }) {
  const body = format && text.startsWith(format) ? text.slice(format.length).trimStart() : text;
  return <><p className={label && 'letter-asked'}>{label && `${label}：`}{body}</p>{body !== text && <details className="guide-letter-format"><summary>给模型的要求：沿新网址查到没有新的为止，再填资料卡</summary><p>{format}</p></details>}</>;
}
