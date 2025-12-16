using DesignerTest.Models;

namespace DesignerTest.Services
{
    public interface IDesignService
    {
        DesignDocument? Get(string id);

        IReadOnlyList<DesignDocument> GetAll();

        DesignDocument Create(string name);

        void Upsert(DesignDocument doc);
    }
}
