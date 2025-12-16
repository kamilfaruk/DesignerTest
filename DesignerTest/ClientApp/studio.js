import createStudioEditor from '@grapesjs/studio-sdk';
import '@grapesjs/studio-sdk/style';

window.addEventListener('DOMContentLoaded', async () => {
    const rootEl = document.getElementById('studio-root');
    if (!rootEl) {
        console.error('studio-root bulunamadı');
        return;
    }

    const licenseKey = rootEl.dataset.licenseKey || '';
    const urlLoad = rootEl.dataset.urlLoad || '';
    const urlSave = rootEl.dataset.urlSave || '';
    const csrf = rootEl.dataset.csrf || '';
    const designId = rootEl.dataset.id || '';

    const $saveStatus = document.getElementById('saveStatus');
    const $btnSave = document.getElementById('btnSave');
    const $name = document.getElementById('designName');

    const setStatus = (t) => {
        if ($saveStatus) $saveStatus.textContent = t || '';
    };

    const apiGet = async (url) => {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('Load failed: ' + res.status);
        return await res.json();
    };

    const apiPost = async (url, data) => {
        const res = await fetch(url, {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-TOKEN': csrf,
            },
            body: JSON.stringify(data),
        });

        if (!res.ok) throw new Error('Save failed: ' + res.status);
        return await res.json().catch(() => ({}));
    };

    // Studio SDK "self" storage adapter
    const storage = {
        type: 'self',
        autosaveChanges: 10,
        autosaveIntervalMs: 3000,

        onLoad: async () => {
            setStatus('Yükleniyor...');
            const data = await apiGet(urlLoad);
            setStatus('');
            // Beklenen: { projectJson, html, css } gibi dönüyorsun
            // Biz sadece "projectJson" (veya project) ile çalışacağız.
            const project =
                data.project ||
                (data.projectJson ? safeJsonParse(data.projectJson) : null);

            return { project };
        },

        onSave: async ({ project, editor }) => {
            setStatus('Kaydediliyor...');

            await apiPost(urlSave, {
                id: designId,
                name: ($name?.value || '').trim(),
                projectJson: JSON.stringify(project || {}),
                html: editor?.getHtml?.() || '',
                css: editor?.getCss?.() || '',
            });

            setStatus('Kaydedildi ✔');
            setTimeout(() => setStatus(''), 1200);
        },
    };

    const fallbackProject = {
        type: 'web',
        default: {
            pages: [
                {
                    name: 'Home',
                    component: `<section style="padding:24px">
            <h1>Yeni Tasarım</h1>
            <p>Sol panelden block sürükle bırak.</p>
          </section>`,
                },
            ],
        },
    };

    try {
        console.log('Studio init...', { designId, hasKey: !!licenseKey, urlLoad, urlSave });

        const studio = await createStudioEditor({
            licenseKey,
            root: rootEl,
            project: fallbackProject,
            storage,

            layout: {
                leftSidebar: { tabs: ['blocks', 'layers', 'pages', 'styles', 'assets'] },
            },

            blocks: { basic: true },
            assets: { upload: false, allowUrl: true },
            styles: { global: true },
        });

        // ✅ Manual save (topbardaki Save)
        if ($btnSave) {
            $btnSave.addEventListener('click', async () => {
                try {
                    // Studio SDK içinden editor'ü almaya çalış
                    const gjs =
                        studio?.editor ||
                        studio?.Editor ||
                        studio?.getEditor?.() ||
                        null;

                    // Gjs yoksa bile storage onSave tetiklemek için project isteyebiliriz
                    // Çoğu sürümde şu komut çalışır: editor.store()
                    if (gjs && typeof gjs.store === 'function') {
                        setStatus('Kaydediliyor...');
                        await gjs.store();
                        setStatus('Kaydedildi ✔');
                        setTimeout(() => setStatus(''), 1200);
                    } else {
                        // gjs'e erişemediysek autosave zaten çalışacak
                        setStatus('Autosave aktif (manuel save hook bulunamadı)');
                        setTimeout(() => setStatus(''), 2000);
                    }
                } catch (e) {
                    console.error('Manual save failed', e);
                    setStatus('Save HATA');
                }
            });
        }

        console.log('Studio ready.');
    } catch (err) {
        console.error('Studio init error:', err);
        setStatus('HATA: ' + (err?.message || err));
        rootEl.innerHTML = `
      <div style="padding:24px;font-family:system-ui;color:#111;background:#fff">
        <h3>Studio açılmadı</h3>
        <pre style="white-space:pre-wrap">${escapeHtml(String(err?.stack || err))}</pre>
      </div>`;
    }
});

function safeJsonParse(str) {
    try {
        const v = JSON.parse(str);
        return v && typeof v === 'object' ? v : null;
    } catch {
        return null;
    }
}

function escapeHtml(s) {
    return s
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}
