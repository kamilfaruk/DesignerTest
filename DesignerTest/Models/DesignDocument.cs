namespace DesignerTest.Models
{
    public class DesignDocument
    {
        public string Id { get; set; } = Guid.NewGuid().ToString("N");
        public string Name { get; set; } = "Untitled";

        public string? ProjectJson { get; set; }  // Studio project data
        public string? Html { get; set; }         // exported html
        public string? Css { get; set; }          // exported css

        public bool IsTemplate { get; set; } = false;
        public bool IsInitialized { get; set; } = false;

        public DateTime UpdatedAtUtc { get; set; } = DateTime.UtcNow;
    }
}
