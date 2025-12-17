using DesignerTest.Models;
using Microsoft.Extensions.Caching.Memory;
using System.Collections.Concurrent;
using Microsoft.AspNetCore.Hosting;
using System.IO;

namespace DesignerTest.Services
{
    public class MemoryDesignService : IDesignService
    {
        private readonly IMemoryCache _cache;
        private readonly IWebHostEnvironment _env;
        private static readonly ConcurrentDictionary<string, byte> _index = new();
        private string PortfolioTemplatePath => Path.Combine(_env.WebRootPath, "templates", "portfolio");
        public MemoryDesignService(IMemoryCache cache, IWebHostEnvironment env)
        {
            _cache = cache;
            _env = env;
            SeedTemplatesIfMissing();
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

        public IReadOnlyList<DesignDocument> GetTemplates()
        {
            return GetAll().Where(x => x.IsTemplate).ToList();
        }

        public void ApplyTemplateTo(string targetId, string templateId)
        {
            var target = Get(targetId) ?? throw new InvalidOperationException("Target not found");
            var template = Get(templateId) ?? throw new InvalidOperationException("Template not found");
            if (!template.IsTemplate) throw new InvalidOperationException("Not a template");

            target.ProjectJson = template.ProjectJson; // kopya: template değişmez
            target.Html = null;
            target.Css = null;
            target.IsInitialized = true;

            Upsert(target);
        }

        public void InitializeEmpty(string targetId, string emptyProjectJson)
        {
            var target = Get(targetId) ?? throw new InvalidOperationException("Target not found");
            target.ProjectJson = emptyProjectJson;
            target.Html = null;
            target.Css = null;
            target.IsInitialized = true;

            Upsert(target);
        }

        private void SeedTemplatesIfMissing()
        {
            // Template Id'leri sabit tut ki her restart'ta aynı kalsın
            var t1Id = "tpl_landing_001";
            var t2Id = "tpl_portfolio_001";
            var t3Id = "tpl_product_001";

            EnsureTemplate(t1Id, "Landing Page", GetTemplateJson(), GetTemplateHtml(), GetTemplateCss());
            EnsureTemplate(t2Id, "Portfolio", GetTemplateJson(), GetTemplateHtml(), GetTemplateCss());
            EnsureTemplate(t3Id, "Product Page", GetTemplateJson(), GetTemplateHtml(), GetTemplateCss());
        }

        private void EnsureTemplate(string id, string name, string projectJson, string html, string css)
        {
            var existing = Get(id);
            if (existing != null) return;

            var doc = new DesignDocument
            {
                Id = id,
                Name = name,
                IsTemplate = true,
                IsInitialized = true,
                ProjectJson = projectJson,
                Html = html,
                Css = css,
                UpdatedAtUtc = DateTime.UtcNow
            };

            Upsert(doc);
        }

        private string GetTemplateJson()
        {
            var path = Path.Combine(PortfolioTemplatePath, "project.json");
            return ReadFileSafe(path);
        }

        private string GetTemplateHtml()
        {
            var path = Path.Combine(PortfolioTemplatePath, "index.html");
            return ReadFileSafe(path);
        }

        private string GetTemplateCss()
        {
            var path = Path.Combine(PortfolioTemplatePath, "style.css");
            return ReadFileSafe(path);
        }

        private static string ReadFileSafe(string path)
        {
            if (!File.Exists(path))
                throw new FileNotFoundException($"Template file not found: {path}");

            return File.ReadAllText(path);
        }
    }
}
