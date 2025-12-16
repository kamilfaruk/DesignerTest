using DesignerTest.Options;
using DesignerTest.Services;
using Microsoft.AspNetCore.Antiforgery;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllersWithViews();

builder.Services.Configure<GrapesJsOptions>(builder.Configuration.GetSection("GrapesJs"));

// Fetch ile kolay CSRF
builder.Services.AddAntiforgery(o => o.HeaderName = "X-CSRF-TOKEN");

// In-memory servis
builder.Services.AddSingleton<IDesignService, MemoryDesignService>();

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseStaticFiles();

app.UseRouting();

app.UseAuthorization();

app.MapControllerRoute(
    name: "default",
    pattern: "{controller=Design}/{action=Index}/{id?}");

app.Run();
