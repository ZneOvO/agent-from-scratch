/** Single catalog composition. Media generation does not write student work. */
import { introductions } from './intro-content.mjs';
import { topicCatalog } from './topics-content.mjs';
export const levels=topicCatalog.map((level,index)=>({...level,intro:introductions[index]}));
export const uiSourceCommit="9b2629e76f4b836e2e816a61c28e58877b590b8d";
export const provenance="原创教学图解；实际 ComponentGraphic/ComponentIcon 与 nodeGeometry 端口；L5 使用最终 SessionKernelEditor / LoopEditor 的只读真实卡片截图；图解不修改学生作品。";
export const officialSources=[
  {
    "url": "https://api-docs.deepseek.com/",
    "checkedAt": "2026-11-02",
    "scope": "官方 API 入口、base URL 与 deepseek-flash 示例"
  },
  {
    "url": "https://api-docs.deepseek.com/quick_start/error_codes/",
    "checkedAt": "2026-11-02",
    "scope": "401 / 402 / 429"
  },
  {
    "url": "https://api-docs.deepseek.com/quick_start/pricing/",
    "checkedAt": "2026-11-02",
    "scope": "按用量与余额计费；不引用固定价格或免费额度"
  },
  {
    "url": "https://platform.deepseek.com/api_keys",
    "checkedAt": "2026-11-02",
    "scope": "公开访问 403，未登录，未核实登录后页面，只画明确标注流程图"
  }
];
