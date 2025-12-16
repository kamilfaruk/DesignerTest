import { defineConfig } from 'vite';

export default defineConfig({
    root: '.',                 // proje kökü
    publicDir: false,          // MVC wwwroot kullanıyoruz, vite public'e gerek yok

    build: {
        outDir: 'wwwroot/dist',
        emptyOutDir: true,

        rollupOptions: {
            input: {
                studio: 'ClientApp/studio.js',
            },
            output: {
                // Hashsiz sabit isimler
                entryFileNames: 'studio.js',
                chunkFileNames: 'chunks/[name].js',
                assetFileNames: (assetInfo) => {
                    // CSS dosyası sabit isim olsun
                    if (assetInfo.name && assetInfo.name.endsWith('.css')) return 'studio.css';
                    return 'assets/[name][extname]';
                },
            },
        },
    },

    server: {
        strictPort: true,
        port: 5173,
    },
});
