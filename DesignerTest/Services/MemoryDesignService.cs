using DesignerTest.Models;
using Microsoft.Extensions.Caching.Memory;
using System.Collections.Concurrent;

namespace DesignerTest.Services
{
    public class MemoryDesignService : IDesignService
    {
        private readonly IMemoryCache _cache;
        private static readonly ConcurrentDictionary<string, byte> _index = new();

        public MemoryDesignService(IMemoryCache cache)
        {
            _cache = cache;
        }

        private static string Key(string id) => $"design:{id}";

        public DesignDocument? Get(string id)
        {
            if (string.IsNullOrWhiteSpace(id)) return null;
            _cache.TryGetValue(Key(id), out DesignDocument? doc);
            return doc;
        }

        public IReadOnlyList<DesignDocument> GetAll()
        {
            var list = new List<DesignDocument>();
            foreach (var id in _index.Keys)
            {
                if (_cache.TryGetValue(Key(id), out DesignDocument? doc) && doc != null)
                    list.Add(doc);
            }
            return list
                .OrderByDescending(x => x.UpdatedAtUtc)
                .ToList();
        }

        public DesignDocument Create(string name)
        {
            var doc = new DesignDocument
            {
                Id = Guid.NewGuid().ToString("N"),
                Name = string.IsNullOrWhiteSpace(name) ? "Untitled" : name.Trim(),
                UpdatedAtUtc = DateTime.UtcNow
            };

            Upsert(doc);
            return doc;
        }

        public void Upsert(DesignDocument doc)
        {
            doc.UpdatedAtUtc = DateTime.UtcNow;
            _cache.Set(Key(doc.Id), doc, new MemoryCacheEntryOptions
            {
                SlidingExpiration = TimeSpan.FromHours(12)
            });
            _index.TryAdd(doc.Id, 0);
        }
    }
}
