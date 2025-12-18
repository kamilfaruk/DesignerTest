using DesignerTest.Models;
using DesignerTest.Models.Dto;
using DesignerTest.Options;
using DesignerTest.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Text.Json;
using System.IO.Compression;
using System.Text;

namespace DesignerTest.Controllers
{
    public class DesignController : Controller
    {
        private readonly IDesignService _designService;
        private readonly GrapesJsOptions _opt;

        public DesignController(IDesignService designService, IOptions<GrapesJsOptions> opt)
        {
            _designService = designService;
            _opt = opt.Value;
        }

        public IActionResult Index()
        {
            var vm = new DesignIndexVm
            {
                Items = _designService.GetAll()
                   .Select(x => new DesignListItem
                   {
                       Id = x.Id,
                       Name = x.Name,
                       UpdatedAtUtc = x.UpdatedAtUtc
                   })
                   .ToList()
            };
            return View(vm);
        }

        [HttpPost]
        [ValidateAntiForgeryToken]
        public IActionResult New(string? name)
        {
            var doc = _designService.Create(name ?? "Untitled");
            return RedirectToAction(nameof(Build), new { id = doc.Id });
        }

        [HttpGet]
        public IActionResult Build(string id)
        {
            var doc = _designService.Get(id);
            if (doc == null) return NotFound();

            if (string.IsNullOrWhiteSpace(_opt.LicenseKey))
                return Content("GrapesJs:LicenseKey boş. appsettings.json içine gir.");

            var vm = new DesignBuildVm
            {
                Id = doc.Id,
                Name = doc.Name,
                LicenseKey = _opt.LicenseKey,
                ShowTemplateModal = !doc.IsTemplate && !doc.IsInitialized
            };

            return View(vm);
        }

        [HttpGet]
        public IActionResult Render(string id)
        {
            var doc = _designService.Get(id);
            if (doc == null) return NotFound();
            return View(doc);
        }

        // ---- API ----

        [HttpGet("/design/api/get")]
        public IActionResult ApiGet(string id)
        {
            var doc = _designService.Get(id);
            if (doc == null) return NotFound();

            return Json(new
            {
                id = doc.Id,
                name = doc.Name,
                projectJson = doc.ProjectJson,
                html = doc.Html,
                css = doc.Css,
                updatedAtUtc = doc.UpdatedAtUtc
            });
        }

        [HttpPost("/design/api/save")]
        public IActionResult ApiSave([FromBody] ProjectSaveRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.Id))
                return BadRequest(new { ok = false, error = "Id is required" });

            var doc = _designService.Get(req.Id) ?? new DesignDocument { Id = req.Id };

            //var projectJson = req.ProjectJson.ValueKind == JsonValueKind.Undefined ? "" : req.ProjectJson.GetRawText();

            var projectJson = "";
            if (req.ProjectJson.ValueKind == JsonValueKind.Undefined || req.ProjectJson.ValueKind == JsonValueKind.Null)
            {
                projectJson = "";
            }
            else if (req.ProjectJson.ValueKind == JsonValueKind.String)
            {
                // Frontend JSON.stringify ile string göndermişse
                projectJson = req.ProjectJson.GetString() ?? "";
            }
            else
            {
                // Object/Array ise direkt raw json
                projectJson = req.ProjectJson.GetRawText();
            }

            var name = string.IsNullOrWhiteSpace(req.Name) ? (doc.Name ?? "Untitled") : req.Name.Trim();

            doc.Name = name;
            doc.ProjectJson = projectJson;
            doc.Html = req.Html;
            doc.Css = req.Css;

            _designService.Upsert(doc);

            return Json(new { ok = true, id = doc.Id });
        }


        [HttpGet("/design/api/templates")]
        public IActionResult ApiTemplates()
        {
            var templates = _designService.GetTemplates()
                .Select(x => new
                {
                    id = x.Id,
                    name = x.Name,
                    updatedAtUtc = x.UpdatedAtUtc,
                    previewUrl = Url.Action("Render", "Design", new { id = x.Id }) // iframe bunu açacak
                })
                .ToList();

            return Json(new { items = templates });
        }

        [HttpPost("/design/api/apply-template")]
        public IActionResult ApiApplyTemplate([FromBody] ApplyTemplateRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.TargetId) || string.IsNullOrWhiteSpace(req.TemplateId))
                return BadRequest(new { ok = false, error = "TargetId and TemplateId required" });

            _designService.ApplyTemplateTo(req.TargetId, req.TemplateId);
            return Json(new { ok = true });
        }

        [HttpPost("/design/api/init-empty")]
        public IActionResult ApiInitEmpty([FromBody] InitEmptyRequest req)
        {
            if (string.IsNullOrWhiteSpace(req.TargetId) || string.IsNullOrWhiteSpace(req.EmptyProjectJson))
                return BadRequest(new { ok = false, error = "TargetId and EmptyProjectJson required" });

            _designService.InitializeEmpty(req.TargetId, req.EmptyProjectJson);
            return Json(new { ok = true });
        }

        [HttpGet]
        public IActionResult ExportZip(string id)
        {
            var doc = _designService.Get(id);
            if (doc == null)
                return NotFound();

            // Güvenli fallback'ler
            var html = doc.Html ?? "<!-- empty -->";
            var css = doc.Css ?? "";
            var projectJson = string.IsNullOrWhiteSpace(doc.ProjectJson)
                ? "{}"
                : doc.ProjectJson;

            using var ms = new MemoryStream();
            using (var zip = new ZipArchive(ms, ZipArchiveMode.Create, true))
            {
                AddTextFile(zip, "index.html", html);
                AddTextFile(zip, "styles.css", css);
                AddTextFile(zip, "project.json", projectJson);
            }

            ms.Position = 0;

            var safeName = MakeSafeFileName(doc.Name);
            var fileName = $"{safeName}-{doc.Id}.zip";

            return File(ms.ToArray(), "application/zip", fileName);
        }

        private static void AddTextFile(ZipArchive zip, string fileName, string content)
        {
            var entry = zip.CreateEntry(fileName, CompressionLevel.Fastest);
            using var stream = entry.Open();
            using var writer = new StreamWriter(stream, Encoding.UTF8);
            writer.Write(content);
        }

        private static string MakeSafeFileName(string name)
        {
            foreach (var c in Path.GetInvalidFileNameChars())
                name = name.Replace(c, '_');

            return string.IsNullOrWhiteSpace(name) ? "design" : name;
        }

    }
}