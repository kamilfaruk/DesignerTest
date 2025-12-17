import createStudioEditor from '@grapesjs/studio-sdk';
import '@grapesjs/studio-sdk/style';

window.addEventListener('DOMContentLoaded', async () => {
    const rootEl = document.getElementById('studio-root');
    if (!rootEl) {
        console.error('studio-root bulunamadı');
        return;
    }

    const urlTemplates = rootEl.dataset.urlTemplates || '';
    const urlApplyTemplate = rootEl.dataset.urlApplyTemplate || '';
    const urlInitEmpty = rootEl.dataset.urlInitEmpty || '';
    const showTemplateModal = rootEl.dataset.showTemplateModal === '1';

    const $tplModal = document.getElementById('tplModal');
    const $tplList = document.getElementById('tplList');
    const $tplClose = document.getElementById('tplClose');
    const $btnEmpty = document.getElementById('btnEmpty');
    const $tplStatus = document.getElementById('tplStatus');

    const openTplModal = () => { if ($tplModal) $tplModal.classList.add('show'); };
    const closeTplModal = () => { if ($tplModal) $tplModal.classList.remove('show'); };
    const setTplStatus = (t) => { if ($tplStatus) $tplStatus.textContent = t || ''; };

    const loadTemplates = async () => {
        if (!urlTemplates) return [];
        const res = await fetch(urlTemplates, { credentials: 'same-origin' });
        if (!res.ok) throw new Error('Templates load failed: ' + res.status);
        const data = await res.json();
        return data.items || [];
    };

    const renderTemplates = (items) => {
        if (!$tplList) return;
        $tplList.innerHTML = items.map(t => `
    <div class="tcard" data-tpl-id="${t.id}">
      <div class="tname">${escapeHtml(t.name || '')}</div>
      <div class="tmeta">Template ID: ${escapeHtml(t.id || '')}</div>
    </div>
  `).join('');

        $tplList.querySelectorAll('.tcard').forEach(el => {
            el.addEventListener('click', async () => {
                const templateId = el.getAttribute('data-tpl-id');
                if (!templateId) return;

                try {
                    setTplStatus('Şablon uygulanıyor...');
                    await apiPost(urlApplyTemplate, { targetId: designId, templateId });
                    setTplStatus('Tamam. Yenileniyor...');
                    window.location.reload(); // en sorunsuz yol
                } catch (e) {
                    console.error(e);
                    setTplStatus('HATA: Şablon uygulanamadı');
                }
            });
        });
    };

    if ($btnEmpty) {
        $btnEmpty.addEventListener('click', async () => {
            try {
                setTplStatus('Boş tasarım hazırlanıyor...');
                await apiPost(urlInitEmpty, {
                    targetId: designId,
                    emptyProjectJson: JSON.stringify(fallbackProject || {})
                });
                setTplStatus('Tamam. Yenileniyor...');
                window.location.reload();
            } catch (e) {
                console.error(e);
                setTplStatus('HATA: Boş tasarım hazırlanamadı');
            }
        });
    }

    if ($tplClose) $tplClose.addEventListener('click', closeTplModal);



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

        if (showTemplateModal) {
            try {
                openTplModal();
                setTplStatus('Şablonlar yükleniyor...');
                const items = await loadTemplates();
                renderTemplates(items);
                setTplStatus(items.length ? '' : 'Şablon bulunamadı.');
            } catch (e) {
                console.error(e);
                setTplStatus('HATA: Şablon listesi yüklenemedi');
            }
        }

        console.log('Modal show.');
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
