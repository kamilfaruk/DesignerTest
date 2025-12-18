import createStudioEditor from '@grapesjs/studio-sdk';
import '@grapesjs/studio-sdk/style';

window.addEventListener('DOMContentLoaded', async () => {
    const rootEl = document.getElementById('studio-root');
    if (!rootEl) {
        console.error('studio-root bulunamadı');
        return;
    }

    // ====== Build.cshtml'den dataset ======
    const licenseKey = rootEl.dataset.licenseKey || '';
    const urlLoad = rootEl.dataset.urlLoad || '';
    const urlSave = rootEl.dataset.urlSave || '';
    const csrf = rootEl.dataset.csrf || '';
    const designId = rootEl.dataset.id || '';

    const showTemplateModal = rootEl.dataset.showTemplateModal === 'true';
    const templatesUrl = rootEl.dataset.urlTemplates || '';
    const applyTemplateUrl = rootEl.dataset.urlApplyTemplate || '';
    const initEmptyUrl = rootEl.dataset.urlInitEmpty || '';

    // ====== UI refs ======
    const $saveStatus = document.getElementById('saveStatus');
    const $btnSave = document.getElementById('btnSave');
    const $name = document.getElementById('designName');

    const setStatus = (t) => {
        if ($saveStatus) $saveStatus.textContent = t || '';
    };

    // ====== HTTP helpers ======
    const apiGet = async (url) => {
        const res = await fetch(url, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('GET failed: ' + res.status);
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

        if (!res.ok) throw new Error('POST failed: ' + res.status);
        return await res.json().catch(() => ({}));
    };

    // ====== fallback project (wrapper) ======
    // Studio'ya init'te bu veriliyor (type:web + default)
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

    // Studio storage/onLoad için gereken "project data" => fallbackProject.default
    const fallbackProjectData = fallbackProject.default;

    // Wrapper veya farklı tipleri normalize et
    const normalizeProjectData = (maybe) => {
        if (!maybe) return null;

        // Senin wrapper formatın geldiyse -> default'a indir
        if (maybe && typeof maybe === 'object' && maybe.type && maybe.default) {
            return maybe.default && typeof maybe.default === 'object' ? maybe.default : null;
        }

        // Normal project data ise direkt kullan
        if (maybe && typeof maybe === 'object') return maybe;

        return null;
    };

    // ====== Studio storage adapter ======
    const storage = {
        type: 'self',
        autosaveChanges: 10,
        autosaveIntervalMs: 3000,

        onLoad: async () => {
            setStatus('Yükleniyor...');
            const data = await apiGet(urlLoad);
            setStatus('');

            // API { projectJson: "..." } dönüyor
            const raw = data?.projectJson ? safeJsonParse(data.projectJson) : null;
            const projectData = normalizeProjectData(raw);

            // ⚠️ Boş veya geçersizse project döndürme:
            // Studio, init'te verdiğimiz fallbackProject ile açılır.
            if (!projectData) return {};

            return { project: projectData };
        },

        onSave: async ({ project, editor }) => {
            setStatus('Kaydediliyor...');

            // project burada zaten "project data" formatında gelir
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

    // ====== Template Modal (iframe preview) ======
    const openTemplateModalIfNeeded = async () => {
        if (!showTemplateModal) return;

        const modal = document.getElementById('tplModal');
        const grid = document.getElementById('tplGrid');
        const btnEmpty = document.getElementById('btnCreateEmpty');
        const btnClose = document.getElementById('tplCloseBtn');

        if (!modal || !grid) {
            console.warn('Template modal elementleri yok (tplModal/tplGrid).');
            return;
        }

        const close = () => (modal.style.display = 'none');

        if (btnClose) btnClose.addEventListener('click', close);

        // liste çek
        const json = await apiGet(templatesUrl);
        const items = json?.items || [];

        grid.innerHTML = '';

        const makeCard = (t) => {
            const el = document.createElement('div');
            el.className = 'tpl-card';
            el.innerHTML = `
        <div class="tpl-frameWrap">
          <iframe
            class="tpl-frame"
            loading="lazy"
            sandbox="allow-same-origin allow-forms allow-scripts"
            src="${t.previewUrl}">
          </iframe>
        </div>
        <div class="tpl-meta">
          <div>
            <div class="tpl-name">${escapeHtml(t.name || '')}</div>
            <div class="tpl-id">${escapeHtml(t.id || '')}</div>
          </div>
          <button class="tpl-pickBtn" type="button">Seç</button>
        </div>
      `;

            const btn = el.querySelector('.tpl-pickBtn');
            btn?.addEventListener('click', async (ev) => {
                ev.preventDefault();
                ev.stopPropagation();

                setStatus('Şablon uygulanıyor...');
                await apiPost(applyTemplateUrl, { targetId: designId, templateId: t.id });
                close();
                location.reload();
            });

            return el;
        };

        items.forEach((t) => grid.appendChild(makeCard(t)));

        if (btnEmpty) {
            btnEmpty.addEventListener('click', async () => {
                setStatus('Boş tasarım hazırlanıyor...');

                // ✅ wrapper değil, project-data kaydediyoruz
                await apiPost(initEmptyUrl, {
                    targetId: designId,
                    emptyProjectJson: JSON.stringify(fallbackProjectData),
                });

                close();
                location.reload();
            });
        }

        modal.style.display = 'flex';
    };

    try {
        // Modal gerekiyorsa göster
        await openTemplateModalIfNeeded();

        console.log('Studio init...', { designId, hasKey: !!licenseKey, urlLoad, urlSave });

        const studio = await createStudioEditor({
            licenseKey,
            root: rootEl,

            // init'te wrapper veriyoruz
            project: fallbackProject,

            storage,

            layout: {
                leftSidebar: { tabs: ['blocks', 'layers', 'pages', 'styles', 'assets'] },
            },

            blocks: { basic: true },
            assets: { upload: false, allowUrl: true },
            styles: { global: true },
        });

        // Manual save
        if ($btnSave) {
            $btnSave.addEventListener('click', async () => {
                try {
                    const gjs = studio?.editor || studio?.Editor || studio?.getEditor?.() || null;
                    if (gjs && typeof gjs.store === 'function') {
                        setStatus('Kaydediliyor...');
                        await gjs.store();
                        setStatus('Kaydedildi ✔');
                        setTimeout(() => setStatus(''), 1200);
                    } else {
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
    return String(s)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}
