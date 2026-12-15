// 核对记录存在哪。默认放进仓库：make-manifest.mjs 要读播放核对的结果，没有它就不能重建素材清单。
export const evidenceDirectory = process.env.TUTORIAL_EVIDENCE_DIR ?? 'scripts/tutorials/evidence';
