using System.Text.Json;

namespace DesignerTest.Models.Dto
{
    public sealed class ProjectSaveRequest
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public JsonElement ProjectJson { get; set; }
        public string? Html { get; set; }
        public string? Css { get; set; }
    }
}
