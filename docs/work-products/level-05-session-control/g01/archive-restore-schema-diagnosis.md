# 分块归档恢复：精确请求契约错误

此前3026f09的无调用恢复“通过”结论撤回：完整IndexedDB导入/导出逐字hash和独立production compile是真实通过；本地sessionHeads.unverifiable=[]只是原保存状态，不能作为本次服务器验签成功。实际截图顶部有Request schema or version is invalid，启动入口不可用。原截图/备份/日志保留。真实B零调用，canonical22和锁未改。

实际headless生产UI loop：pnpm exec tsx tests/fixtures/level05/real-recovery-readonly.ts --conditionals-repair-diagnostic。捕获POST /agent-sessions/<A>/archive-uploads/<id>/complete，235B，HTTP400 SESSION_SCOPE / Request schema or version is invalid。请求字段schemaVersion/workspaceId/agentSessionId/commandId/uploadId。begin/chunks完成未报错，不能把这个失败归因64MiB归档或16MiB请求限制；当前反馈发生在complete请求严格schema入口。

最小原Schema比较见logs/complete-upload-schema-comparison-20261010.txt：相同五字段CompleteSessionArchiveUploadRequestSchema.safeParse失败，唯一Zod issue=unrecognized_keys [schemaVersion]；只去掉schemaVersion即通过。apps/web/src/workspace/session-recovery.ts最终使用{...base,uploadId}携带schemaVersion；packages/contracts/src/session.ts的CompleteSessionArchiveUploadRequestSchema严格只允许四字段。后端没有进入重组archive校验；该校验失败会给不同的SESSION_EVIDENCE_INVALID。

n06负责前端构造正确四字段并以实际restoreSessionArchive跨16MiB分块路径回归，不修改契约/信任/限额。g01未修改产品。修复后使用相同完整真实102MB state复验，严格新增断言实际A/B服务器archive GET200及unverifiable=[]，记录每侧恢复组数，最后选中B；compile403a、完整原state/hash、0validator和22不变是另列条件，不能替代实际restore。不会强行提交混合配置来绕过UI。

本轮隐私：诊断响应仅status/code/path/request字段名和byte count，没有HTTP认证headers/真实key/私钥；原完整备份此前精确扫描两key及私钥均0命中。
