using System;
using System.Collections.Generic;
using System.Linq;

namespace AgentLearningLauncher
{
    internal sealed class TemporaryCredential
    {
        internal string Token, Secret, BindingId, Format;
        internal Dictionary<string, object> Connection, Target;
        internal DateTime Expires;
    }
    /** Bounded independent references. A new picker never evicts another component's secret. */
    internal sealed class CredentialReferences
    {
        private readonly Dictionary<string, TemporaryCredential> pending = new Dictionary<string, TemporaryCredential>();
        private readonly Dictionary<string, TemporaryCredential> imported = new Dictionary<string, TemporaryCredential>();
        private readonly Func<DateTime> now;
        internal CredentialReferences(Func<DateTime> now = null) { this.now = now ?? (() => DateTime.UtcNow); }
        internal void Sweep()
        {
            foreach (var entries in new[] { pending, imported })
                foreach (var item in entries.Where(pair => pair.Value.Expires <= now()).ToArray()) { entries.Remove(item.Key); item.Value.Secret = null; }
        }
        internal void AddPending(TemporaryCredential value) { Add(pending, value, 5); }
        internal void AddImported(TemporaryCredential value) { Add(imported, value, 30); }
        private void Add(Dictionary<string, TemporaryCredential> entries, TemporaryCredential value, int minutes)
        {
            Sweep(); if (entries.Count >= 64) throw new InvalidOperationException("Credential reference capacity reached.");
            value.Token = Guid.NewGuid().ToString("N"); value.Expires = now().AddMinutes(minutes); entries.Add(value.Token, value);
        }
        internal TemporaryCredential TakePending(string token) { Sweep(); TemporaryCredential value; pending.TryGetValue(token, out value); pending.Remove(token); return value; }
        internal TemporaryCredential GetImported(string token) { Sweep(); TemporaryCredential value; imported.TryGetValue(token, out value); return value; }
        internal void Cancel(string token) { var value = TakePending(token); if (value != null) value.Secret = null; }
        internal void Release(string token) { var value = GetImported(token); imported.Remove(token); if (value != null) value.Secret = null; }
        internal void Clear() { foreach (var value in pending.Values.Concat(imported.Values)) value.Secret = null; pending.Clear(); imported.Clear(); }
    }
}
