using DesignerTest.Models;
using DesignerTest.Models.Dto;
using DesignerTest.Options;
using DesignerTest.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using System.Text.Json;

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
                LicenseKey = _opt.LicenseKey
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

            var projectJson = req.ProjectJson.ValueKind == JsonValueKind.Undefined ? "" : req.ProjectJson.GetRawText();


            var name = string.IsNullOrWhiteSpace(req.Name) ? (doc.Name ?? "Untitled") : req.Name.Trim();

            doc.Name = name;
            doc.ProjectJson = projectJson;
            doc.Html = req.Html;
            doc.Css = req.Css;

            _designService.Upsert(doc);

            return Json(new { ok = true, id = doc.Id });
        }
    }
}