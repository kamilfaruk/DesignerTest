namespace DesignerTest.Models.Dto
{
    public sealed class DesignIndexVm
    {
        public List<DesignListItem> Items { get; set; } = new();
    }
    public sealed class DesignListItem
    {
        public string Id { get; set; } = "";
        public string Name { get; set; } = "";
        public DateTime UpdatedAtUtc { get; set; }
    }
}
