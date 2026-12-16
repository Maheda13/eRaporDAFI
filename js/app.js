(() => {
  'use strict';
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
  const {
    api, call, esc, spin, setStatus, setSession, clearSession, isAuthenticated,
    getBootSnapshot, setBootSnapshot, clearBootSnapshot
  } = window.ERAPOR;

  let DATA = {};
  let USER = null;
  let LAST_STATS = null;
  let bootLegacyFallback = false;
  let bgSyncRunning = false;
  let skipNextInitialDashLoad = false;
  let CURRENT_RAPOR_DATA = null;
  let CURRENT_ARCHIVE_RAPOR_DATA = null;
  let CURRENT_MONITOR_DATA = null;
  let CURRENT_CLASS_AVG_DATA = null;
  let CURRENT_PROGRESS_DATA = null;
  let CURRENT_ARCHIVE_DATA = null;
  let CAPAIAN_CACHE = [];
  let KOKURIKULER_CACHE = null;
  let WORKBENCH_CACHE = null;
  let WORKBENCH_KIND = 'all';
  let WORKBENCH_SHOW_DONE = false;
  let CAPAIAN_SHOW_DONE = false;
  let STATUS_SHOW_DONE_ALL = false;
  let WALI_ALERT_OPEN = false;
  let ADMIN_CACHE = null;
  let SISWA_CACHE = [];
  let CURRENT_JOURNEY_DATA = null;
  let INDUK_STUDENTS_CACHE = [];
  let PORTAL_LINKS_CACHE = { wali: [], admin: [] };
  let CURRENT_PORTAL_TOKEN = '';
  let CURRENT_PORTAL_DATA = null;
  let gradeDirty = false;
  let pendingSave = false;
  let nilaiSeq = 0;        // guard muat tabel nilai agar request lama tidak menimpa yang baru
  let nLastFilters = { k: '', m: '', s: '', t: '' };
  let toastTimer = 0;
  let navSeq = 0;          // guard navigasi async: hasil lambat tak menimpa klik berikutnya
  let capaianSeq = 0;      // guard muat capaian: respons pilihan lama tak menimpa yang baru
  let kokurikulerSeq = 0;  // guard muat kokurikuler: cegah respons usang menimpa tabel
  let workbenchSeq = 0;    // guard muat kartu tugas: pemanggil bersaing tak menggandakan kartu
  let absenSeq = 0;        // guard muat absensi / catatan wali
  let ekstraSeq = 0;       // guard muat ekstrakurikuler
  let tahfidzSeq = 0;      // guard muat capaian tahfidz
  let siswaListSeq = 0;    // guard muat dropdown siswa rapor
  let archiveSeq = 0;      // guard muat arsip & rapor arsip
  let indukSeq = 0;        // guard muat buku induk
  let monitorSeq = 0;      // guard muat monitoring leger
  let classAvgSeq = 0;     // guard muat rata-rata semua kelas
  let capaianTrackSeq = 0; // guard muat pelacakan capaian & kaidah
  let raporPreviewSeq = 0; // guard muat preview rapor aktif
  let pendingWorkbenchMode = null; // mode STS/SAS yang dipilih dari kartu tugas dashboard
  let pendingKokActId = '';        // ID kegiatan kokurikuler tujuan dari dashboard Wali Kelas
  let activeRaporTab = 'aktif';   // tab rapor yang sedang aktif ('aktif'|'arsip')
  let activeAbsenTab = 'sia';     // tab absensi ('sia'|'catatan')
  let activePlotTab = 'asg';      // tab penugasan ('asg'|'mapel'|'ekstra')
  let activeCapaianTab = 'sts';   // tab deskripsi capaian ('sts'|'sas')
  let activeNilaiMode = 'sts';    // tab mode nilai ('sts'|'sas')
  let activeKokTab = 'kegiatan';  // tab kokurikuler ('kegiatan'|'nilai')
  let activeMonTab = 'leger';     // tab monitor ('leger'|'capaian'|'kaidah')
  let activeSiswaTab = 'list';    // tab siswa ('list'|'form'|'promo'|'portal')
  let activeAkunTab = 'list';     // tab akun ('list'|'edit'|'reset'|'audit')
  let activeSetTab = 'periode';   // tab pengaturan ('periode'|'sekolah'|'bobot')
  let PENDING_ROLE_AUTH = null;   // hasil login sementara saat memilih peran aktif
  let TAHFIDZ_CACHE = null;       // cache halaman Capaian Tahfidz BTQ
  let CURRENT_GRADE_ROWS = [];    // data terakhir baris nilai dari server
  let editingMapelOrigin = null;  // { kode, kelas } saat edit mapel
  let editingEkstraOrigin = null; // kode saat edit ekstra
  let resetUsername = '';
  // Draft form di luar tabel nilai — lihat blok "Draft form generik" di bawah.
  const draftDirty = Object.create(null);      // nama form → true bila ada isian belum disimpan
  const draftBaseline_ = Object.create(null);  // nama form → snapshot JSON data server terakhir
  const draftSaveTimers = Object.create(null); // debounce simpan draft per form
  const selectPrev = Object.create(null);      // nilai select sebelum diubah (untuk revert saat batal)
  const selectStable = Object.create(null);    // nilai terakhir yang sah — cadangan bila focusin tak terpicu
  const draftPrevKey = Object.create(null);    // kunci draft sebelum select diubah (lihat catatan di draftConfirmLeave)
  // Select yang perubahannya memindahkan target form → perlu guard + rekam nilai lama.
  const DRAFT_SELECT_IDS = [
    'c-kelas', 'c-mapel',
    'a-kelas', 'a-sem', 'a-thn',
    'e-kelas', 'e-sem', 'e-thn',
    'th-kelas', 'th-sem', 'th-thn',
    'k-kelas', 'k-sem', 'k-thn', 'k-kegiatan-select'
  ];
  // Select → nama draft yang targetnya dipindahkan oleh select tersebut.
  const SELECT_DRAFT_OWNER = {
    'c-kelas': 'capaian', 'c-mapel': 'capaian',
    'a-kelas': ['absen', 'catatan'], 'a-sem': ['absen', 'catatan'], 'a-thn': ['absen', 'catatan'],
    'e-kelas': 'ekstra', 'e-sem': 'ekstra', 'e-thn': 'ekstra',
    'th-kelas': 'tahfidz', 'th-sem': 'tahfidz', 'th-thn': 'tahfidz',
    'k-kelas': 'kokurikuler', 'k-sem': 'kokurikuler', 'k-thn': 'kokurikuler', 'k-kegiatan-select': 'kokurikuler'
  };

  const BTQ_HAFALAN_RE = /\b(hafalan|tashih|tahfidz|btq|qur['’`]?an)\b/i;

  const PERIOD_OPTIONS = [
    ['Ganjil', '2025/2026'], ['Genap', '2025/2026'],
    ['Ganjil', '2026/2027'], ['Genap', '2026/2027'],
    ['Ganjil', '2027/2028'], ['Genap', '2027/2028'],
    ['Ganjil', '2028/2029'], ['Genap', '2028/2029']
  ];

  // -------------------------------------------- consistency + safe rendering
  function toast(message, ok) {
    let el = $('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.className = 'toast'; document.body.appendChild(el);
      // Toast galat tidak hilang sendiri → sediakan cara menutupnya.
      el.addEventListener('click', () => el.classList.remove('toast-visible'));
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault(); el.classList.remove('toast-visible');
        }
      });
    }
    el.textContent = message;
    el.classList.toggle('toast-error', !ok);
    el.classList.add('toast-visible');
    clearTimeout(toastTimer);
    // Galat TIDAK hilang sendiri: guru butuh waktu membaca dan menindaklanjuti.
    // Toast galat hanya bisa ditutup manual (klik/Enter) atau saat toast berikutnya tampil.
    if (!ok) { el.setAttribute('role', 'alert'); el.setAttribute('aria-live', 'assertive'); el.tabIndex = 0; el.title = 'Klik untuk menutup'; }
    else { el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.removeAttribute('tabindex'); el.removeAttribute('title'); }
    if (ok) toastTimer = setTimeout(() => el.classList.remove('toast-visible'), 4500);
  }

  // ======================================================= Focus trap modal
  // Modal ber-aria-modal wajib: (1) memindahkan fokus ke dalamnya, (2)
  // menahan Tab di dalamnya, (3) menutup dengan Escape, (4) mengembalikan
  // fokus ke elemen pemicu. Semua itu sebelumnya tidak ada.
  let activeModal = null;        // { el, restoreTo }
  function focusablesIn(container) {
    if (!container) return [];
    return $$('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', container)
      .filter(el => el.offsetParent !== null || el === document.activeElement);
  }
  function onModalKeydown(e) {
    if (!activeModal) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (typeof activeModal.onEscape === 'function') activeModal.onEscape();
      return;
    }
    if (e.key !== 'Tab') return;
    const list = focusablesIn(activeModal.el);
    if (!list.length) { e.preventDefault(); return; }
    const first = list[0], last = list[list.length - 1];
    const cur = document.activeElement;
    if (!activeModal.el.contains(cur)) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && cur === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && cur === last) { e.preventDefault(); first.focus(); }
  }
  function openModalFocus(el, onEscape) {
    if (!el) return;
    if (activeModal && activeModal.el !== el) closeModalFocus();
    activeModal = { el: el, restoreTo: document.activeElement, onEscape: onEscape };
    document.addEventListener('keydown', onModalKeydown, true);
    const list = focusablesIn(el);
    // Fokuskan tombol pertama yang masuk akal (hindari checkbox tanpa label).
    const preferred = el.querySelector('.btn-primary') || list[0] || el;
    if (preferred && typeof preferred.focus === 'function') preferred.focus();
  }
  function closeModalFocus() {
    if (!activeModal) return;
    const restore = activeModal.restoreTo;
    const el = activeModal.el;
    document.removeEventListener('keydown', onModalKeydown, true);
    activeModal = null;
    // Kembalikan fokus ke pemicu supaya pengguna keyboard tidak "kehilangan tempat".
    if (restore && typeof restore.focus === 'function' && document.contains(restore) && !el.contains(restore)) {
      try { restore.focus(); } catch (_) {}
    }
  }

  // ============================================== Widget Tab (ARIA + keyboard)
  // Sebelumnya semua tab hanya punya aria-selected: tidak ada tabindex
  // berpindah, tidak ada navigasi panah, dan role=tabpanel tidak pernah ada —
  // pembaca layar mengumumkan "tab" tanpa pernah tahu panel mana yang terbuka.
  //
  // Perbaikan dilakukan tanpa menyentuh 11 handler tab satu per satu:
  //  - semua tab diberi tabindex -1 kecuali yang terpilih (roving tabindex),
  //  - tablist mendapat handler panah kiri/kanan/Home/End,
  //  - aria-selected yang berubah secara otomatis menyelaraskan tabindex,
  //  - tiap tombol tab dihubungkan ke panelnya lewat aria-controls bila panel itu
  //    ada di DOM (yang tidak punya panel tetap tabvalid, hanya tanpa tautan).
  let tabSyncQueued = false;
  function syncTabWidgets() {
    tabSyncQueued = false;
    $$('[role="tablist"]').forEach(list => {
      if (!list.dataset.tabBound) {
        list.dataset.tabBound = '1';
        list.addEventListener('keydown', onTabListKeydown);
      }
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const selected = tabs.filter(t => t.getAttribute('aria-selected') === 'true');
      tabs.forEach(t => {
        const isSel = t.getAttribute('aria-selected') === 'true';
        // Roving tabindex: hanya tab terpilih yang masuk urutan Tab.
        t.setAttribute('tabindex', isSel ? '0' : '-1');
        if (!t.hasAttribute('aria-controls')) {
          const panel = tabPanelFor(t);
          if (panel && panel.id) {
            t.setAttribute('aria-controls', panel.id);
            if (!panel.hasAttribute('role')) panel.setAttribute('role', 'tabpanel');
            if (!panel.hasAttribute('aria-labelledby')) panel.setAttribute('aria-labelledby', t.id);
            if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '0');
          }
        }
      });
      // Bila tidak ada yang terpilih (keadaan transisi), jangan sampai
      // seluruh tablist keluar dari urutan Tab.
      if (!selected.length && tabs.length) tabs[0].setAttribute('tabindex', '0');
    });
  }
  /**
   * Cari panel milik sebuah tab. Dipetakan lewat pola id yang sudah dipakai
   * aplikasi ({prefix}-tab-{nama} ↔ panel dengan nama sama), plus peta
   * eksplisit untuk tab yang penamaannya tidak berpola.
   */
  const TAB_PANEL_MAP_ = {
    'btn-m': 'view-manual', 'btn-u': 'view-upload',
    'cap-tab-sts': 'c-sts-pane', 'cap-tab-sas': 'c-sas-pane',
    'nilai-doc-sts': 'view-manual', 'nilai-doc-sas': 'view-manual',
    'abs-tab-sia': 'view-abs-sia', 'abs-tab-catatan': 'view-abs-catatan',
    'kok-tab-kegiatan': 'view-kok-kegiatan', 'kok-tab-nilai': 'view-kok-nilai', 'kok-tab-narasi': 'view-kok-narasi',
    'rapor-tab-active': 'p-cetak', 'rapor-tab-archive': 'p-arsip', 'rapor-tab-portal': 'p-portal-mgr',
    'mon-tab-leger': 'view-mon-leger', 'mon-tab-avg': 'view-mon-avg', 'mon-tab-capaian': 'view-mon-capaian', 'mon-tab-kaidah': 'view-mon-kaidah',
    'siswa-tab-list': 'view-siswa-list', 'siswa-tab-form': 'view-siswa-form',
    'siswa-tab-promo': 'view-siswa-promo', 'siswa-tab-portal': 'view-siswa-portal',
    'akun-tab-list': 'view-akun-list', 'akun-tab-edit': 'view-akun-edit',
    'akun-tab-reset': 'view-akun-reset', 'akun-tab-audit': 'view-akun-audit',
    'plot-tab-asg': 'view-plot-asg', 'plot-tab-mapel': 'view-plot-mapel', 'plot-tab-ekstra': 'view-plot-ekstra',
    'set-tab-periode': 'view-set-periode', 'set-tab-sekolah': 'view-set-sekolah', 'set-tab-bobot': 'view-set-bobot'
  };
  function tabPanelFor(tabEl) {
    if (!tabEl || !tabEl.id) return null;
    const mapped = TAB_PANEL_MAP_[tabEl.id];
    if (mapped) { const el = document.getElementById(mapped); if (el) return el; }
    // Pola cadangan: buang "-tab" dari id, lalu cari panel berawalan sama.
    const base = tabEl.id.replace(/-tab-/, '-').replace(/-tab$/, '');
    return document.getElementById(base) || null;
  }
  function onTabListKeydown(e) {
    const list = e.currentTarget;
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'))
      .filter(t => !t.disabled && !t.classList.contains('hidden') && !t.closest('.hidden') && t.offsetParent !== null);
    if (!tabs.length) return;
    const idx = tabs.indexOf(e.target);
    if (idx < 0) return;
    let next = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    else return;
    e.preventDefault();
    tabs[next].focus();
    // Aktivasi mengikuti fokus (pola "automatic activation") — tab di sini
    // murah, tidak memicu permintaan jaringan.
    tabs[next].click();
    if (tabSyncQueued) return;
    tabSyncQueued = true;
    (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0))(syncTabWidgets);
  }
  /** Panggil setelah aria-selected berubah agar tabindex ikut menyesuaikan. */
  function scheduleTabSync() {
    if (tabSyncQueued) return;
    tabSyncQueued = true;
    (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 0))(syncTabWidgets);
  }


  // Mekanisme draft yang sebelumnya HANYA ada di tabel nilai kini dipakai
  // bersama oleh form lain. Tujuannya satu: isian yang belum disimpan tidak
  // boleh hilang diam-diam saat guru berganti filter, tab, atau halaman.
  //
  // Aturan:
  //  - Satu draft per "target" (mis. kelas|mapel|periode) — bukan satu per form.
  //    Berganti target berarti MENYIMPAN draft lama, bukan membuangnya.
  //  - Perbandingan dilakukan terhadap baseline (data server terakhir yang
  //    dimuat ke form), jadi "kotor" berarti benar-benar berbeda dari server.
  //  - sessionStorage, bukan localStorage: isian bisa berisi catatan tentang
  //    siswa dan tidak boleh tertinggal di komputer bersama setelah tab ditutup.
  const DRAFT_NS_ = 'rFormDraft.1.';
  const DRAFT_TTL_MS_ = 12 * 60 * 60 * 1000;   // 12 jam — melewati satu hari mengajar
  const DRAFT_DEFS_ = {
    capaian: {
      label: 'Deskripsi Capaian',
      anchor: '#c-form-box',
      keyParts: ['#c-sem', '#c-thn', '#c-kelas', '#c-mapel'],
      fields: ['#c-text', '#c-sas-text'],
      describe: parts => 'STS/SAS ' + (parts[2] || '-') + ' · ' + (parts[3] || '-'),
      onRestore: () => { updateCapaianCount(); }
    },
    catatan: {
      label: 'Catatan Wali Kelas',
      anchor: '#cw-table',
      indicator: 'absen',
      keyParts: ['#a-sem', '#a-thn', '#a-kelas'],
      fields: ['#cw-table'],
      rowFields: { '#cw-table': ['tr[data-cw-nis]', ['.cw-spiritual', '.cw-sosial', '.cw-catatan', '.cw-keputusan']] },
      describe: parts => 'Kelas ' + (parts[2] || '-'),
      onRestore: () => {}
    },
    absen: {
      label: 'Absensi Siswa',
      anchor: '#a-table',
      indicator: 'absen',
      keyParts: ['#a-sem', '#a-thn', '#a-kelas'],
      fields: ['#a-table'],
      rowFields: { '#a-table': ['tr[data-n]', ['.s', '.i', '.a']] },
      describe: parts => 'Kelas ' + (parts[2] || '-'),
      onRestore: () => {}
    },
    ekstra: {
      label: 'Nilai Ekstrakurikuler',
      anchor: '#e-table',
      keyParts: ['#e-sem', '#e-thn', '#e-kelas', () => getActiveAssessmentPhase()],
      fields: ['#e-table'],
      rowFields: { '#e-table': ['tr[data-n]', ['.e-kode', '.e-val']] },
      describe: parts => 'Kelas ' + (parts[2] || '-') + (parts[3] ? ' (' + parts[3].toUpperCase() + ')' : ''),
      onRestore: () => {
        $$('#e-table .eks-entry').forEach(entry => {
          const sel = entry.querySelector('.e-kode'), prevEl = entry.querySelector('.eks-desc-preview');
          if (sel && prevEl) {
            const desc = getEkstraMasterDesc(sel.value);
            prevEl.textContent = desc || (sel.value ? '(Belum ada deskripsi standar)' : '-');
          }
        });
      }
    },
    kokurikuler: {
      label: 'Penilaian Kokurikuler',
      anchor: '#k-table',
      keyParts: ['#k-sem', '#k-thn', '#k-kelas', '#k-kegiatan-select'],
      fields: ['#k-table'],
      rowFields: { '#k-table': ['tr[data-nis]', ['.k-dim-val']] },
      describe: parts => 'Kegiatan ' + (parts[3] || '-'),
      onRestore: () => {}
    },
    tahfidz: {
      label: 'Capaian Tahfidz',
      anchor: '#th-table',
      keyParts: ['#th-sem', '#th-thn', '#th-kelas'],
      fields: ['#th-table'],
      rowFields: { '#th-table': ['tr[data-th-nis]', ['.th-hafalan', '.th-tashih']] },
      describe: parts => 'Kelas ' + (parts[2] || '-'),
      onRestore: () => {
        $$('#th-table tr[data-th-nis]').forEach(tr => updateTahfidzRowPreview(tr));
        updateTahfidzSummary();
      }
    },
    siswa: {
      label: 'Form Data Siswa',
      anchor: '#view-siswa-form .filter-bar',
      keyParts: [],
      fields: ['#w-nis', '#w-nisn', '#w-nama', '#w-kelas-input', '#w-status-input'],
      describe: () => ($('#w-nis')?.value ? 'NIS ' + $('#w-nis').value : 'Siswa baru'),
      onRestore: () => {}
    }
  };

  function draftKeyPartValue(part) {
    return typeof part === 'function' ? part() : ($(part)?.value || '');
  }
  /** Nilai kunci draft = gabungan nilai select penentu target (saat ini). */
  function draftKeyOf(name, parts) {
    const def = DRAFT_DEFS_[name];
    if (!def) return '';
    return (parts || def.keyParts.map(draftKeyPartValue)).join('|');
  }
  function draftFullKey(name, key) {
    return DRAFT_NS_ + name + '.' + (key !== undefined ? key : draftKeyOf(name));
  }

  /** Baca isi form ke objek biasa. Baris tabel dibaca per NIS/N agar stabil. */
  function draftSnapshotOf(name) {
    const def = DRAFT_DEFS_[name];
    const snap = {};
    if (!def) return snap;
    (def.fields || []).forEach(sel => {
      const el = $(sel);
      if (!el) return;
      const rowCfg = def.rowFields && def.rowFields[sel];
      if (!rowCfg) { snap[sel] = el.value; return; }
      const [rowSel, cellSels] = rowCfg;
      const rows = {};
      $$(rowSel, el).forEach(row => {
        const id = row.dataset.cwNis || row.dataset.n || row.dataset.nis || '';
        if (!id) return;
        if (name === 'ekstra') {
          rows[id] = Array.from(row.querySelectorAll('.eks-entry')).map(entry => ({
            kode: entry.querySelector('.e-kode')?.value || '',
            nilai: entry.querySelector('.e-val')?.value || ''
          }));
          return;
        }
        if (name === 'kokurikuler') {
          const dims = {};
          row.querySelectorAll('.k-dim-val').forEach(sel => {
            if (!sel.disabled && sel.dataset.dim) dims[sel.dataset.dim] = sel.value;
          });
          rows[id] = { dims };
          return;
        }
        const vals = {};
        cellSels.forEach(cs => {
          const inp = row.querySelector(cs);
          if (inp && !inp.disabled) vals[cs] = inp.value;
        });
        rows[id] = vals;
      });
      snap[sel] = rows;
    });
    return snap;
  }

  /** Apakah isi form sekarang berbeda dari baseline (data server terakhir)? */
  function draftIsDirty(name) {
    const base = draftBaseline_[name];
    if (!base) return false;
    return JSON.stringify(draftSnapshotOf(name)) !== base;
  }

  /**
   * Tetapkan acuan "data server terakhir" untuk sebuah form.
   * CATATAN PENTING: fungsi ini TIDAK menghapus draft tersimpan. Baseline
   * dipasang tepat setelah data server dimuat — pada saat itu draft lama milik
   * target yang sama justru harus ditawarkan (lihat draftOfferRestore).
   * Penghapusan draft dilakukan draftCommitSaved setelah simpan berhasil.
   */
  function draftSetBaseline(name) {
    draftBaseline_[name] = JSON.stringify(draftSnapshotOf(name));
    draftDirty[name] = false;
    // Simpan nilai select penentu target saat ini sebagai acuan "sah terakhir".
    // Dipakai untuk mengembalikan pilihan bila konfirmasi tinggalkan form dibatalkan,
    // termasuk ketika focusin tidak terpicu (perubahan programatis/nav).
    const def = DRAFT_DEFS_[name];
    if (def && def.keyParts) def.keyParts.forEach(sel => { if (typeof sel === 'string') selectRemember($(sel)); });
    draftPaintIndicator(name);
  }
  /** Setelah simpan ke server berhasil: baseline baru + draft usang dibuang. */
  function draftCommitSaved(name) {
    draftSetBaseline(name);
    draftClearSaved(name);
    draftBanner(name)?.classList.add('hidden');
  }

  /**
   * @param {string} name
   * @param {string} [keyOverride] Kunci tujuan penyimpanan. Dipakai saat target
   *   SEDANG berpindah: `change` pada select sudah memindahkan nilai select ke
   *   target baru, padahal isi form masih milik target lama. Tanpa override,
   *   draft milik kelas A akan tersimpan di bawah kunci kelas B.
   */
  function draftStore(name, keyOverride) {
    const def = DRAFT_DEFS_[name];
    if (!def) return;
    const key = keyOverride !== undefined ? keyOverride : draftKeyOf(name);
    if (!key) return;
    try {
      if (!draftIsDirty(name)) { sessionStorage.removeItem(draftFullKey(name, key)); return; }
      const parts = keyOverride !== undefined ? key.split('|') : def.keyParts.map(draftKeyPartValue);
      sessionStorage.setItem(draftFullKey(name, key), JSON.stringify({
        t: Date.now(), label: def.describe(parts),
        v: draftSnapshotOf(name)
      }));
    } catch (_) { /* quota/private mode: draft dilewati, bukan kegagalan fatal */ }
  }
  function draftStoreSoon(name) {
    clearTimeout(draftSaveTimers[name]);
    draftSaveTimers[name] = setTimeout(() => draftStore(name), 400);
  }
  function draftClearSaved(name, key) {
    try { sessionStorage.removeItem(draftFullKey(name, key)); } catch (_) {}
  }
  function draftReadSaved(name, key) {
    try {
      const raw = sessionStorage.getItem(draftFullKey(name, key));
      if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || !d.v || !d.t || Date.now() - d.t > DRAFT_TTL_MS_) {
        sessionStorage.removeItem(draftFullKey(name, key));
        return null;
      }
      return d;
    } catch (_) { return null; }
  }
  /** Buang draft kedaluwarsa seluruh form — dipanggil sekali saat boot. */
  function draftSweepExpired() {    try {
      const now = Date.now();
      Object.keys(sessionStorage).forEach(k => {
        if (k.indexOf(DRAFT_NS_) !== 0) return;
        let d = null;
        try { d = JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (_) { d = null; }
        if (!d || !d.t || now - d.t > DRAFT_TTL_MS_) sessionStorage.removeItem(k);
      });
    } catch (_) {}
  }

  function draftApplySnapshot(name, snap) {
    const def = DRAFT_DEFS_[name];
    if (!def || !snap) return;
    Object.keys(snap).forEach(sel => {
      const el = $(sel);
      if (!el) return;
      const rowCfg = def.rowFields && def.rowFields[sel];
      if (!rowCfg) { el.value = snap[sel] ?? ''; return; }
      const [rowSel] = rowCfg;
      const rows = snap[sel] || {};
      $$(rowSel, el).forEach(row => {
        const id = row.dataset.cwNis || row.dataset.n || row.dataset.nis || '';
        const vals = rows[id];
        if (!vals) return;
        if (name === 'ekstra' && Array.isArray(vals)) {
          const listEl = row.querySelector('.eks-list');
          if (listEl) {
            listEl.innerHTML = (vals.length ? vals : [{ kode: '', nilai: '' }]).map(it => buildEkstraEntryHtml({ kodeEkstra: it.kode, nilai: it.nilai })).join('');
            const entries = listEl.querySelectorAll('.eks-entry');
            vals.forEach((it, idx) => {
              if (!entries[idx]) return;
              const kSel = entries[idx].querySelector('.e-kode'), vSel = entries[idx].querySelector('.e-val');
              if (kSel && !kSel.disabled) kSel.value = it.kode || '';
              if (vSel && !vSel.disabled) vSel.value = it.nilai || '';
            });
          }
          return;
        }
        if (name === 'kokurikuler' && vals && typeof vals === 'object' && vals.dims) {
          row.querySelectorAll('.k-dim-val').forEach(sel => {
            const dk = sel.dataset.dim;
            if (!sel.disabled && dk && Object.prototype.hasOwnProperty.call(vals.dims, dk)) {
              sel.value = vals.dims[dk] || '';
            }
          });
          return;
        }
        Object.keys(vals).forEach(cs => {
          const inp = row.querySelector(cs);
          if (inp && !inp.disabled) inp.value = vals[cs];
        });
      });
    });
  }

  /** Banner draft: dibuat sekali per form, ditempel sebelum form-nya. */
  function draftBanner(name) {
    const def = DRAFT_DEFS_[name];
    if (!def) return null;
    let el = $('#draft-banner-' + name);
    if (el) return el;
    const anchor = $(def.anchor);
    const host = anchor && anchor.parentElement ? anchor.parentElement : null;
    if (!host) return null;
    el = document.createElement('div');
    el.id = 'draft-banner-' + name;
    el.className = 'callout draft-banner hidden';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const text = document.createElement('span');
    text.className = 'draft-banner-text';
    text.id = 'draft-text-' + name;
    const acts = document.createElement('div');
    acts.className = 'draft-banner-actions';
    const restore = document.createElement('button');
    restore.type = 'button'; restore.className = 'btn-secondary';
    restore.textContent = 'Pulihkan Isian';
    restore.addEventListener('click', () => draftRestore(name));
    const discard = document.createElement('button');
    discard.type = 'button'; discard.className = 'btn-secondary';
    discard.textContent = 'Buang';
    discard.addEventListener('click', () => draftDiscard(name));
    acts.append(restore, discard);
    el.append(text, acts);
    host.insertBefore(el, anchor);
    return el;
  }

  function draftPaintIndicator(name) {
    const def = DRAFT_DEFS_[name];
    if (!def) return;
    const el = $('#dirty-' + (def.indicator || name));
    if (!el) return;
    // Beberapa form berbagi satu indikator (Absensi & Catatan Wali ada di dua
    // tab halaman yang sama) — tampilkan kotor bila SALAH SATU belum disimpan.
    const group = def.indicator ? Object.keys(DRAFT_DEFS_).filter(k => DRAFT_DEFS_[k].indicator === def.indicator) : [name];
    const dirty = group.some(k => !!draftDirty[k]);
    el.textContent = dirty ? 'Ada isian belum disimpan' : 'Tersimpan';
    el.classList.toggle('is-dirty', dirty);
  }

  /** Tandai form berubah: hitung kotor, simpan draft, perbarui indikator. */
  function draftTouch(name) {
    const def = DRAFT_DEFS_[name];
    if (!def || !draftBaseline_[name]) return;
    draftDirty[name] = draftIsDirty(name);
    draftPaintIndicator(name);
    if (draftDirty[name]) draftStoreSoon(name);
  }

  /** Tawarkan pemulihan draft tersimpan untuk target yang sedang aktif. */
  function draftOfferRestore(name) {
    const def = DRAFT_DEFS_[name];
    if (!def) return;
    const saved = draftReadSaved(name);
    const banner = draftBanner(name);
    if (!banner) return;
    const text = $('#draft-text-' + name);
    if (!saved) { banner.classList.add('hidden'); return; }
    const diff = JSON.stringify(saved.v) !== JSON.stringify(draftSnapshotOf(name));
    if (!diff) { draftClearSaved(name); banner.classList.add('hidden'); return; }
    if (text) text.textContent = 'Ada isian ' + (saved.label || def.label) + ' yang belum disimpan dari sesi sebelumnya.';
    banner.classList.remove('hidden');
  }

  function draftRestore(name) {
    const saved = draftReadSaved(name);
    if (!saved || !saved.v) return;
    draftApplySnapshot(name, saved.v);
    draftDirty[name] = true;
    draftPaintIndicator(name);
    draftBanner(name)?.classList.add('hidden');
    const def = DRAFT_DEFS_[name];
    if (def && typeof def.onRestore === 'function') { try { def.onRestore(); } catch (_) {} }
    toast('Isian dipulihkan. Jangan lupa simpan ke server.', true);
  }

  function draftDiscard(name) {
    draftClearSaved(name);
    draftBaseline_[name] = JSON.stringify(draftSnapshotOf(name));
    draftDirty[name] = false;
    draftPaintIndicator(name);
    draftBanner(name)?.classList.add('hidden');
    toast('Draft lokal dibuang.', true);
  }

  /**
   * Dipanggil SEBELUM berpindah target (ganti kelas/mapel/periode/tab/halaman).
   * Bila ada isian belum disimpan, minta konfirmasi; bila batal, kembalikan
   * select ke nilai sebelumnya supaya UI tidak berbohong soal target aktif.
   * @returns {Promise<boolean>} true = boleh lanjut
   */
  async function draftConfirmLeave(name, what, selectEl) {
    const def = DRAFT_DEFS_[name];
    if (!def || !draftDirty[name]) {
      delete draftPrevKey[name];
      return true;
    }
    // Nilai lama WAJIB diambil SEBELUM dialog dibuka. Saat dialog ditutup,
    // closeModalFocus() mengembalikan fokus ke elemen pemicu — itu memicu
    // focusin yang akan menimpa catatan selectPrev dengan nilai BARU. Tanpa
    // salinan ini, "Batal" justru mengunci pilihan yang baru saja ditolak.
    const prevValue = (selectEl && selectEl.id)
      ? (selectPrev[selectEl.id] !== undefined ? selectPrev[selectEl.id] : selectStable[selectEl.id])
      : undefined;
    const ok = await confirmBar('Ada isian ' + def.label + ' yang belum disimpan. ' + what, 'Tinggalkan');
    if (!ok) {
      if (selectEl && selectEl.id && prevValue !== undefined && prevValue !== '') {
        selectEl.value = prevValue;
        // Segarkan catatan agar percobaan berikutnya memakai acuan yang benar.
        selectPrev[selectEl.id] = prevValue;
        selectStable[selectEl.id] = prevValue;
      }
      return false;
    }
    draftDirty[name] = false;
    // Simpan di bawah kunci SEBELUM pindah — isinya milik target lama.
    draftStore(name, draftPrevKey[name] !== undefined ? draftPrevKey[name] : draftKeyOf(name));
    delete draftPrevKey[name];
    draftPaintIndicator(name);
    return true;
  }
  /** Catat nilai select yang sedang sah (dipanggil tiap kali target berhasil dipasang). */
  function selectRemember(el) {
    if (el && el.id) selectStable[el.id] = el.value;
  }

  /** Apakah ada draft kotor di form mana pun (untuk beforeunload). */
  function anyDraftDirty() {
    return Object.keys(draftDirty).some(k => draftDirty[k]);
  }

  /**
   * Aksi Ctrl/Cmd+S: jalankan penyimpanan milik halaman yang sedang terlihat.
   * Pemetaan halaman → aksi sengaja eksplisit supaya tidak pernah menyimpan
   * form yang tidak terlihat (mis. nilai saat user ada di halaman capaian).
   */
  function draftHandleSaveShortcut() {
    const visible = $('.page-section:not(.hidden)');
    const id = visible ? visible.id : '';
    const run = sel => { const b = $(sel); if (b && !b.disabled) b.click(); return !!b; };
    let target = '';
    if (id === 'p-nilai') target = '#p-nilai [data-action="saveNilaiManual"]';
    else if (id === 'p-capaian') target = '#p-capaian [data-action="saveCapaian"]';
    else if (id === 'p-absen') target = activeAbsenTab === 'catatan' ? '[data-action="saveCatatanWali"]' : '[data-action="saveAbsen"]';
    else if (id === 'p-ekstra') target = '[data-action="saveEkstra"]';
    else if (id === 'p-kokurikuler') {
      if (activeKokTab === 'nilai' && isKokWalas()) target = '[data-action="saveKokurikulerNilai"]';
      else if (activeKokTab === 'kegiatan' && !KOK_FORM_HIDDEN && isKokWaka()) target = '[data-action="saveKokurikulerKegiatan"]';
      else target = '';
    }
    else if (id === 'p-siswa') target = activeSiswaTab === 'form' ? '[data-action="saveSiswa"]' : '';
    else if (id === 'p-pengaturan') target = activeSetTab === 'sekolah' ? '[data-action="saveSchoolSettings"]' : activeSetTab === 'bobot' ? '[data-action="savePeriodWeights"]' : '';
    else if (id === 'p-tahfidz') target = '[data-action="saveTahfidz"]';
    if (!target) { toast('Tidak ada form yang bisa disimpan di halaman ini.', false); return; }
    if (!run(target)) toast('Tombol simpan tidak tersedia saat ini.', false);
  }

  // --------------------------------------------- Overlay Loading Awal (Adopsi eRAKS)
  // Layar progres penuh saat startup / sesudah login, diselaraskan dengan #boot-view
  // sebagai fallback detail & tombol "Coba lagi" bila terjadi error jaringan/timeout.
  const BOOT_STEPS = ['session', 'initial', 'dashboard'];
  const BOOT_SAFETY_TIMEOUT_MS = 25000;
  let bootRetry = null;   // callback "Coba lagi" terakhir
  let bootCurrentStep = 'session';
  let activeBootId = 0;
  let bootSafetyTimer = null;
  let loadingHideTimer = null;

  function setLoadingStatus(text) {
    const el = $('#appLoadingStatus');
    if (el && typeof text === 'string') el.textContent = text;
  }
  function showLoadingOverlay(text) {
    const overlay = $('#appLoadingOverlay');
    if (!overlay) return;
    if (loadingHideTimer) { clearTimeout(loadingHideTimer); loadingHideTimer = null; }
    if (text) setLoadingStatus(text);
    overlay.style.display = 'flex';
    // Reflow sebelum melepas .app-loading-hide agar transisi opacity aktif kembali
    void overlay.offsetWidth;
    overlay.classList.remove('app-loading-hide');
  }
  function hideLoadingOverlay() {
    const overlay = $('#appLoadingOverlay');
    if (!overlay) return;
    if (loadingHideTimer) { clearTimeout(loadingHideTimer); loadingHideTimer = null; }
    overlay.classList.add('app-loading-hide');
    loadingHideTimer = setTimeout(() => {
      overlay.style.display = 'none';
      loadingHideTimer = null;
    }, 450);
  }
  function clearBootSafetyTimer() {
    if (bootSafetyTimer) { clearTimeout(bootSafetyTimer); bootSafetyTimer = null; }
  }

  function bootStart(validated, runId) {
    clearBootSafetyTimer();
    bootCurrentStep = validated ? 'initial' : 'session';
    showLoadingOverlay(validated ? 'Memuat data awal kelas & mapel...' : 'Memeriksa sesi login...');
    $('#boot-view')?.classList.add('hidden');
    $('#login-view')?.classList.add('hidden');
    $('#reset-view')?.classList.add('hidden');
    $('#boot-error')?.classList.add('hidden');
    $('#boot-retry')?.classList.add('hidden');
    bootRetry = null;
    // Reset status semua langkah untuk fallback #boot-view bila nanti gagal.
    BOOT_STEPS.forEach(k => {
      const step = document.querySelector('[data-boot-step="' + k + '"]');
      if (step) step.classList.remove('is-active', 'is-done', 'is-error');
    });
    // Safety timeout ala eRAKS agar pengguna tidak pernah terjebak di layar loading.
    bootSafetyTimer = setTimeout(() => {
      if (runId !== activeBootId) return;
      activeBootId++;
      bootStep(bootCurrentStep, 'error');
      bootFail('Waktu muat terlalu lama. Periksa koneksi internet Anda lalu coba lagi.', () => enterApp(validated, { forceFresh: true }));
    }, BOOT_SAFETY_TIMEOUT_MS);
  }
  function bootStep(key, state) {
    const step = document.querySelector('[data-boot-step="' + key + '"]');
    if (!step) return;
    // Satu langkah aktif dalam satu waktu; keadaan sebelumnya ditutup sebagai selesai.
    BOOT_STEPS.forEach(k => {
      const el = document.querySelector('[data-boot-step="' + k + '"]');
      if (el && k !== key) el.classList.remove('is-active');
    });
    step.classList.toggle('is-active', state === 'active');
    step.classList.toggle('is-done', state === 'done');
    step.classList.toggle('is-error', state === 'error');
  }
  function bootDone() {
    clearBootSafetyTimer();
    $('#boot-view')?.classList.add('hidden');
    hideLoadingOverlay();
    bootRetry = null;
  }
  /** Gagal di tengah boot: tutup overlay lalu tampilkan pesan + Coba lagi pada #boot-view. */
  function bootFail(message, retry) {
    clearBootSafetyTimer();
    hideLoadingOverlay();
    $('#boot-view')?.classList.remove('hidden');
    $('#boot-error').textContent = message;
    $('#boot-error').classList.remove('hidden');
    const btn = $('#boot-retry');
    btn.classList.remove('hidden');
    bootRetry = retry;
  }

  function setBusy(button, busy, text) {
    if (!button) return;
    button.disabled = !!busy;
    if (busy) {
      button.dataset.originalText = button.innerHTML;
      const cl = button.classList;
      const iconOnly = !!(cl && typeof cl.contains === 'function' && (cl.contains('btn-icon-only') || cl.contains('icon-btn')));
      button.innerHTML = '<i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i>' + (iconOnly ? '' : (' ' + esc(text || 'Memproses…')));
      button.setAttribute('aria-busy', 'true');
    } else {
      if (button.dataset.originalText) button.innerHTML = button.dataset.originalText;
      delete button.dataset.originalText;
      button.removeAttribute('aria-busy');
    }
  }
  /** Buat tombol ikon aksi tabel/kartu agar konsisten dengan title & aria-label. */
  function makeIconBtn(cfg) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cfg.className || 'btn-secondary btn-icon-only';
    const ic = document.createElement('i');
    ic.className = 'fas ' + cfg.icon;
    ic.setAttribute('aria-hidden', 'true');
    b.appendChild(ic);
    if (cfg.title) b.title = cfg.title;
    if (cfg.ariaLabel || cfg.title) b.setAttribute('aria-label', cfg.ariaLabel || cfg.title);
    if (cfg.action) b.dataset.action = cfg.action;
    if (cfg.dataset) Object.keys(cfg.dataset).forEach(k => { if (cfg.dataset[k] !== undefined) b.dataset[k] = cfg.dataset[k]; });
    if (cfg.disabled) b.disabled = true;
    return b;
  }

  function safeMsg(id, text, ok) {
    const el = document.getElementById(id);
    if (!el) return;
    el.replaceChildren();
    if (!text) return;
    const span = document.createElement('span');
    span.className = (ok ? 'text-green-700 bg-green-50 border-green-200' : 'text-red-700 bg-red-50 border-red-200') + ' font-bold text-sm px-3 py-1.5 rounded border block text-center shadow-sm soft-pop';
    span.textContent = text;
    // Galat ditandai sebagai alert dan TIDAK dihapus otomatis — pesan gagal
    // ("NIS 123 tidak ditemukan") harus tetap terbaca saat guru memperbaikinya.
    if (!ok) { span.setAttribute('role', 'alert'); span.setAttribute('aria-live', 'assertive'); }
    el.appendChild(span);
    if (ok) setTimeout(() => { if (span.parentNode === el) el.replaceChildren(); }, 5000);
    else { span.title = 'Klik untuk menutup'; span.style.cursor = 'pointer'; span.addEventListener('click', () => span.remove()); }
  }
  function buildSkeletonHtml(mode, count) {
    const n = Math.max(1, Number(count) || 4);
    if (mode === 'cards') {
      return '<div class="sk-wrap" role="status" aria-live="polite" aria-label="Memuat data"><div class="sk-grid">'
        + Array.from({ length: n }, () => '<div class="sk-card"><span class="sk-line sk-line--title"></span><span class="sk-line"></span><span class="sk-line sk-line--sm"></span></div>').join('')
        + '</div></div>';
    }
    return '<div class="sk-wrap" role="status" aria-live="polite" aria-label="Memuat data">'
      + Array.from({ length: n }, () => '<div class="sk-row"><span class="sk-line"></span><span class="sk-line"></span><span class="sk-line sk-line--sm"></span></div>').join('')
      + '</div>';
  }

  /**
   * Konfirmasi inline menggantikan dialog native (Tahap 10) — dialog bawaan OS
   * memblokir thread & tampil beda tiap platform. Bar muncul di bawah layar dengan
   * `okLabel` khusus untuk aksi berisiko (mis. "Jalankan Promosi").
   * @returns {Promise<boolean>} true bila pengguna menekan tombol ya.
   */
  function confirmBar(text, okLabel) {
    return new Promise(resolve => {
      let backdrop = $('#confirm-backdrop');
      if (!backdrop) {
        backdrop = document.createElement('div');
        backdrop.id = 'confirm-backdrop';
        backdrop.className = 'fixed inset-0 bg-black/35 backdrop-blur-[2px] z-[65] hidden';
        document.body.appendChild(backdrop);
      }
      let el = $('#confirm-bar');
      if (!el) {
        el = document.createElement('div');
        el.id = 'confirm-bar';
        el.className = 'confirm-bar';
        document.body.appendChild(el);
      }
      el.replaceChildren();
      el.setAttribute('role', 'alertdialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Konfirmasi');
      el.setAttribute('aria-describedby', 'confirm-msg-text');
      const msg = document.createElement('p'); msg.className = 'confirm-msg'; msg.id = 'confirm-msg-text'; msg.textContent = text;
      const no = document.createElement('button');
      no.type = 'button'; no.className = 'btn-secondary'; no.textContent = 'Batal';
      const yes = document.createElement('button');
      yes.type = 'button'; yes.className = 'btn-primary'; yes.textContent = okLabel || 'Ya, lanjutkan';
      const row = document.createElement('div'); row.className = 'confirm-actions'; row.append(no, yes);
      el.append(msg, row);
      // Urutan DOM Batal→Ya tapi fokus awal di Ya; Tab/Shift+Tab ditahan di dalam.
      backdrop.classList.remove('hidden');
      el.classList.remove('hidden');
      const done = ok => {
        el.classList.add('hidden');
        backdrop.classList.add('hidden');
        closeModalFocus();
        resolve(ok);
      };
      yes.onclick = () => done(true);
      no.onclick = () => done(false);
      backdrop.onclick = () => done(false);
      openModalFocus(el, () => done(false));
      yes.focus();
    });
  }

  function setOptions(select, options, placeholder) {
    select.replaceChildren();
    if (placeholder !== false) {
      const option = document.createElement('option');
      option.value = ''; option.textContent = placeholder || '-Pilih-';
      select.appendChild(option);
    }
    options.forEach(item => {
      const option = document.createElement('option');
      if (Array.isArray(item)) { option.value = item[0]; option.textContent = item[1]; }
      else { option.value = item.value ?? item; option.textContent = item.label ?? item; }
      select.appendChild(option);
    });
  }

  function populatePeriodSelects() {
    ['n','a','e','s','r','m','sum'].forEach(prefix => {
      const sem = $('#' + prefix + '-sem');
      const year = $('#' + prefix + '-thn');
      if (sem) { setOptions(sem, ['Ganjil','Genap']); }
    if (year) { setOptions(year, [...new Set(PERIOD_OPTIONS.map(x => x[1]))]); }
    });
  }

  /**
   * Terapkan periode aktif (dari server) ke seluruh dropdown periode (Tahap 9).
   *  - Halaman INPUT (n nilai, a absen, e ekstra, r cetak, c capaian) → terkunci
   *    pada periode aktif: value terisi, disabled. Menulis ke periode lain
   *    ditolak server (PERIOD_ARCHIVED), jadi pilihan palsu hanya membingungkan.
   *  - Halaman BACA (s status, m monitor, sum rekap) → bebas pilih dari
   *    daftar periode berisi data (arsip tetap bisa dilihat).
   *  - Kartu pengatur (ap-*) → bebas, untuk Operator/Admin.
   */
  function applyPeriods() {
    const periode = DATA.periode || {};
    const aktif = periode.aktif || null;
    const tersedia = periode.tersedia || [];    // [{semester, tahunAjaran}]
    // Fallback: server belum pernah menyimpan periode & belum ada data —
    // tetap tampilkan pilihan agar UI tidak kosong total.
    const free = tersedia.length ? tersedia.map(p => [p.semester, p.tahunAjaran]) : PERIOD_OPTIONS.map(x => [x[0], x[1]]);
    const setLocked = (prefix) => {
      const sem = $('#' + prefix + '-sem'), year = $('#' + prefix + '-thn');
      [sem, year].forEach(el => { if (el) el.disabled = true; });
      if (!aktif) {
        // Tanpa periode aktif → kosongkan (tulis akan ditolak server PERIOD_NOT_SET).
        [sem, year].forEach(el => { if (el) setOptions(el, [], false); });
        return;
      }
      // Tetap sisakan SATU opsi bernilai periode aktif — select tanpa opsi
      // tidak bisa memegang .value, sehingga tampilannya justru kosong.
      if (sem) { setOptions(sem, [[aktif.semester, aktif.semester]], false); sem.value = aktif.semester; }
      if (year) { setOptions(year, [[aktif.tahunAjaran, aktif.tahunAjaran]], false); year.value = aktif.tahunAjaran; }
    };
    const setFree = (prefix) => {
      const sem = $('#' + prefix + '-sem'), year = $('#' + prefix + '-thn');
      [sem, year].forEach(el => { if (!el) return; el.disabled = false; });
      // Isi semester dari daftar (Ganjil/Genap unik) & tahun dari daftar unik.
      if (sem) { setOptions(sem, [...new Set(free.map(x => x[0]))]); if (aktif) sem.value = aktif.semester; }
      if (year) { setOptions(year, [...new Set(free.map(x => x[1]))]); if (aktif) year.value = aktif.tahunAjaran; }
    };
    ['n','a','e','k','r','c','th'].forEach(setLocked);   // input → terkunci periode aktif
    ['s','m','ma','sum'].forEach(setFree);      // baca → bebas pilih
    // Kartu pengatur Operator/Admin: SELALU sertakan seluruh opsi PERIOD_OPTIONS + tersedia
    // agar Operator tetap bisa berpindah ke semester/tahun ajaran berikutnya.
    if ($('#ap-sem') && $('#ap-thn')) {
      const cy = new Date().getFullYear();
      const dynamicYears = [
        (cy - 1) + '/' + cy,
        cy + '/' + (cy + 1),
        (cy + 1) + '/' + (cy + 2),
        (cy + 2) + '/' + (cy + 3)
      ];
      const allYears = [...new Set([
        ...PERIOD_OPTIONS.map(x => x[1]),
        ...dynamicYears,
        ...tersedia.map(p => p.tahunAjaran),
        ...(aktif ? [aktif.tahunAjaran] : [])
      ])].sort();
      setOptions($('#ap-sem'), ['Ganjil', 'Genap']);
      setOptions($('#ap-thn'), allYears);
      if (aktif) { $('#ap-sem').value = aktif.semester; $('#ap-thn').value = aktif.tahunAjaran; }
    }
    // Sumber tampilan periode kini HANYA badge header #period-badge (Tahap 12):
    // chip 'Periode aktif' per-form dihapus karena menduplikasi badge yang sama.
    const badge = $('#period-badge');
    if (badge) {
      badge.classList.toggle('hidden', !aktif);
      if (aktif) {
        // Beri label eksplisit: seluruh penulisan dikunci ke periode ini, jadi
        // guru harus bisa membacanya sekali lihat tanpa menebak.
        badge.textContent = 'Periode aktif: ' + aktif.semester + ' ' + aktif.tahunAjaran;
        badge.setAttribute('title', 'Periode aktif — semua input dikunci ke ' + aktif.semester + ' ' + aktif.tahunAjaran + '. Ubah di menu Sekolah & Periode (Admin/Operator).');
      } else {
        badge.textContent = '';
      }
    }
    populateSettingsAndWeightForms();
  }

  function readSavedTheme() {
    try { return localStorage.getItem('erapor_theme') === 'dark' ? 'dark' : 'light'; } catch (_) { return 'light'; }
  }
  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    try {
      if (document.documentElement) {
        if (document.documentElement.dataset) document.documentElement.dataset.theme = t;
        else if (document.documentElement.setAttribute) document.documentElement.setAttribute('data-theme', t);
      }
      localStorage.setItem('erapor_theme', t);
    } catch (_) {}
    const isDark = t === 'dark';
    const ico = $('#theme-toggle-icon');
    if (ico) ico.className = isDark ? 'fas fa-sun' : 'fas fa-moon';
    const lbl = $('#theme-toggle-label');
    if (lbl) lbl.textContent = isDark ? 'Mode Terang' : 'Mode Gelap';
    const btn = $('#theme-toggle');
    if (btn) {
      btn.setAttribute('aria-pressed', String(isDark));
      btn.title = isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap';
      btn.setAttribute('aria-label', btn.title);
    }
    const pBtn = $('#portal-theme-toggle');
    if (pBtn) {
      pBtn.setAttribute('aria-pressed', String(isDark));
      pBtn.innerHTML = isDark
        ? '<i class="fas fa-sun" aria-hidden="true"></i> <span>Tema Terang</span>'
        : '<i class="fas fa-moon" aria-hidden="true"></i> <span>Tema Gelap</span>';
    }
  }
  function toggleTheme() {
    let cur = 'light';
    try {
      const root = document.documentElement;
      if (root && root.classList) {
        root.classList.add('theme-switching');
        clearTimeout(toggleTheme._switchTimer);
        toggleTheme._switchTimer = setTimeout(() => root.classList.remove('theme-switching'), 240);
      }
      cur = (root && root.dataset && root.dataset.theme) || readSavedTheme();
    } catch (_) {}
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }
  function showMaintenanceView(message) {
    clearBootSafetyTimer();
    hideLoadingOverlay();
    PENDING_ROLE_AUTH = null;
    ['#login-view', '#role-picker-view', '#reset-view', '#boot-view', '#app-view', '#portal-view'].forEach(sel => $(sel)?.classList.add('hidden'));
    const msgEl = $('#mnt-message');
    if (msgEl) {
      msgEl.textContent = (message && String(message).trim())
        || 'Man Shabara Zhafira. Sedang dilakukan pemeliharaan / sinkronisasi sistem agar layanan lebih optimal.';
    }
    $('#maintenance-view')?.classList.remove('hidden');
  }
  function openMaintenanceAdminLogin() {
    $('#maintenance-view')?.classList.add('hidden');
    $('#login-error')?.classList.add('hidden');
    $('#login-view')?.classList.remove('hidden');
    $('#username-input')?.focus?.();
  }
  function resetAppCachesAndUi() {
    CURRENT_RAPOR_DATA = null;
    CURRENT_ARCHIVE_RAPOR_DATA = null;
    CURRENT_MONITOR_DATA = null;
    CURRENT_PROGRESS_DATA = null;
    CURRENT_ARCHIVE_DATA = null;
    CAPAIAN_CACHE = [];
    KOKURIKULER_CACHE = null;
    WORKBENCH_CACHE = null;
    WORKBENCH_KIND = 'all';
    WORKBENCH_SHOW_DONE = false;
    WALI_ALERT_OPEN = false;
    ADMIN_CACHE = null;
    SISWA_CACHE = [];
    TAHFIDZ_CACHE = null;
    CURRENT_GRADE_ROWS = [];
    CURRENT_JOURNEY_DATA = null;
    INDUK_STUDENTS_CACHE = [];
    PORTAL_LINKS_CACHE = { wali: [], admin: [] };
    capaianFormLoadedKey = '';
    editingMapelOrigin = null;
    editingEkstraOrigin = null;
    pendingWorkbenchCapaian = null;
    pendingWorkbenchMode = null;
    pendingKokActId = '';
    nLastFilters = { k: '', m: '', s: '', t: '' };
    gradeDirty = false;
    pendingSave = false;
    navSeq++; capaianSeq++; kokurikulerSeq++; workbenchSeq++; nilaiSeq++;
    CURRENT_MONITOR_DATA = null;
    CURRENT_CLASS_AVG_DATA = null;
    absenSeq++; ekstraSeq++; tahfidzSeq++; siswaListSeq++; archiveSeq++; indukSeq++; monitorSeq++; classAvgSeq++; capaianTrackSeq++; raporPreviewSeq++;
    Object.keys(draftSaveTimers).forEach(k => { clearTimeout(draftSaveTimers[k]); delete draftSaveTimers[k]; });
    Object.keys(draftDirty).forEach(k => { draftDirty[k] = false; });
    Object.keys(draftBaseline_).forEach(k => { delete draftBaseline_[k]; });
    Object.keys(draftPrevKey).forEach(k => { delete draftPrevKey[k]; });
    Object.keys(selectPrev).forEach(k => { delete selectPrev[k]; });
    Object.keys(selectStable).forEach(k => { delete selectStable[k]; });
    Object.keys(DRAFT_DEFS_).forEach(k => {
      $('#draft-banner-' + k)?.classList.add('hidden');
      draftPaintIndicator(k);
    });
    if (typeof window !== 'undefined') window.__PLOT_MAPEL = null;
    CAPAIAN_SHOW_DONE = false;
    STATUS_SHOW_DONE_ALL = false;
    ['#dash-wali-alert', '#induk-result', '#r-preview', '#ar-preview', '#n-draft-banner', '#pr-preview', '#ak-temp-result', '#ak-new-result', '#s-done-toolbar', '#c-done-bar', '#m-kpi-strip', '#ma-kpi-strip'].forEach(sel => $(sel)?.classList.add('hidden'));
    ['#n-table-area', '#a-table', '#cw-table', '#e-table', '#th-table', '#k-act-list', '#k-table', '#sum-area', '#m-table-head', '#m-table-body', '#m-table-foot', '#ma-table-head', '#ma-table-body', '#ma-table-foot', '#s-area', '#prtl-adm-body', '#prtl-wali-body'].forEach(sel => {
      const el = $(sel);
      if (el) { el.replaceChildren(); if (el.dataset) delete el.dataset.loaded; }
    });
  }
  function handleMaintenanceMode(err) {
    clearSession();
    USER = null; DATA = {}; PENDING_ROLE_AUTH = null;
    resetAppCachesAndUi();
    showMaintenanceView(err && err.message);
  }
  window.onMaintenanceMode = handleMaintenanceMode;
  async function openMaintenanceSettings() {
    await nav('p-pengaturan');
    switchSetTab('periode');
    $('#set-mnt-mode')?.focus?.();
  }

  function resetSessionExpired(err) {
    clearBootSafetyTimer();
    hideLoadingOverlay();
    USER = null; DATA = {}; PENDING_ROLE_AUTH = null; resetUsername = '';
    resetAppCachesAndUi();
    $('#app-view').classList.add('hidden');
    $('#boot-view')?.classList.add('hidden');
    $('#role-picker-view')?.classList.add('hidden');
    $('#maintenance-view')?.classList.add('hidden');
    $('#login-view').classList.remove('hidden');
    $('#reset-view')?.classList.add('hidden');
    const error = $('#login-error');
    error.classList.remove('hidden');
    error.textContent = (err && err.message) || 'Sesi berakhir. Silakan masuk kembali.';
  }
  window.onSessionExpired = resetSessionExpired;

  window.addEventListener('beforeunload', e => {
    // Semua form yang punya draft ikut dijaga, bukan hanya tabel nilai.
    if ((gradeDirty && !pendingSave) || anyDraftDirty()) { e.preventDefault(); e.returnValue = ''; }
  });

  // ------------------------------------------------------------- Login/session
  document.addEventListener('DOMContentLoaded', init);
  function readPortalTokenFromUrl() {
    try {
      const search = (typeof location !== 'undefined' && location && location.search) ? String(location.search) : '';
      if (!search) return '';
      if (typeof URLSearchParams !== 'undefined') return (new URLSearchParams(search).get('portal') || '').trim();
      const m = search.match(/[?&]portal=([^&]+)/);
      return m ? decodeURIComponent(m[1]).trim() : '';
    } catch (_) { return ''; }
  }
  function hasAdminLoginQuery() {
    try {
      const search = (typeof location !== 'undefined' && location && location.search) ? String(location.search) : '';
      if (!search) return false;
      if (typeof URLSearchParams !== 'undefined') {
        const sp = new URLSearchParams(search);
        return sp.get('admin') === '1' || sp.get('login') === 'admin';
      }
      return /[?&](admin=1|login=admin)/.test(search);
    } catch (_) { return false; }
  }
  async function init() {
    try {
      applyTheme(readSavedTheme());
      draftSweepExpired();
      populatePeriodSelects();
      bindEvents();
      const toggleButton = $('#toggle-login-password');
      if (toggleButton) toggleButton.addEventListener('click', toggleLoginPassword);
      // Coba lagi di layar progres (setelah boot gagal karena jaringan/CORS).
      const retry = $('#boot-retry');
      if (retry) retry.addEventListener('click', () => { if (bootRetry) bootRetry(); });

      const portalToken = readPortalTokenFromUrl();
      if (portalToken) {
        await enterPortalMode(portalToken);
        return;
      }

      if (isAuthenticated()) {
        // Seluruh rangkaian (validasi sesi → data awal → dashboard) berjalan di
        // overlay loading ala eRAKS; gagal jaringan menampilkan #boot-view + Coba lagi.
        await enterApp(false);
        return;
      }
      if (!hasAdminLoginQuery()) {
        const pub = await api('getPublicAppStatus', {}, { auth: false, timeout: 6000, silent: true }).catch(() => null);
        if (pub && (pub.maintenanceMode === true || pub.maintenanceMode === 'true')) {
          showMaintenanceView(pub.maintenanceMessage);
          return;
        }
      }
      $('#login-view').classList.remove('hidden');
      hideLoadingOverlay();
    } catch (e) {
      clearBootSafetyTimer();
      hideLoadingOverlay();
      $('#login-view')?.classList.remove('hidden');
      const error = $('#login-error');
      if (error) {
        error.textContent = (e && e.message) || 'Gagal menginisialisasi aplikasi.';
        error.classList.remove('hidden');
      }
    }
  }

  function bindEvents() {
    // React to normal user interaction + delegated events from all dropdowns.
    document.addEventListener('change', async e => {
      const id = e.target && e.target.id;
      if (!id) return;
      // `isTrusted` = false untuk Event yang didispatch programatis (popDrops boot).
      // Auto-load halaman hanya pada interaksi user asli — tanpa guard ini setiap
      // halaman termuat dua kali (dispatch boot + auto-load nav).
      const userGesture = e.isTrusted !== false;
      // `c-kelas` memperbarui pilihan mapel di form; jika user mengubah mapel/kelas secara manual, sinkronkan form dari cache.
      // GUARD: mengganti target akan menimpa kotak teks — tanya dulu bila ada isian
      // yang belum disimpan. Bila batal, kembalikan select ke nilai sebelumnya
      // supaya form tetap menunjuk target yang isinya masih terlihat.
      if (id === 'c-kelas' || id === 'c-mapel') {
        if (userGesture && !(await draftConfirmLeave('capaian', 'Ganti ' + (id === 'c-kelas' ? 'kelas' : 'mata pelajaran') + ' sekarang?', e.target))) {
          return;
        }
        delete selectPrev[id];
        if (id === 'c-kelas') updateSubjects(e.target.value, 'c-mapel');
        syncCapaianFormFromCache(userGesture);
        selectRemember($('#c-kelas')); selectRemember($('#c-mapel'));
        draftSetBaseline('capaian');
        draftOfferRestore('capaian');
        filterMemoSaveFrom('c');
      }
      if (id === 'c-filter') { renderCapaianTable(); }
      if (id === 'n-kelas' || ['n-mapel','n-sem','n-thn'].includes(id)) {
        if (!userGesture) {
          if (id === 'n-kelas') updateSubjects(e.target.value, 'n-mapel');
        } else {
          if (gradeDirty && !pendingSave) {
            const ok = await confirmBar('Ada perubahan nilai yang belum disimpan. Tetap ganti filter dan muat data baru?');
            if (!ok) {
              if ($('#n-kelas') && nLastFilters.k) { $('#n-kelas').value = nLastFilters.k; updateSubjects(nLastFilters.k, 'n-mapel'); }
              if ($('#n-mapel') && nLastFilters.m) $('#n-mapel').value = nLastFilters.m;
              if ($('#n-sem') && nLastFilters.s) $('#n-sem').value = nLastFilters.s;
              if ($('#n-thn') && nLastFilters.t) $('#n-thn').value = nLastFilters.t;
              return;
            }
            gradeDirty = false;
            updateDirtyIndicator();
          }
          if (id === 'n-kelas') updateSubjects(e.target.value, 'n-mapel');
          selectRemember($('#n-kelas')); selectRemember($('#n-mapel'));
          checkAndLoadNilai();
          filterMemoSaveFrom('n');
        }
      }
      if (id === 'a-kelas' || id === 'a-sem' || id === 'a-thn') {
        if (userGesture) {
          const activeKey = activeAbsenTab === 'catatan' ? 'catatan' : 'absen';
          const otherKey = activeKey === 'catatan' ? 'absen' : 'catatan';
          if (draftDirty.absen && draftDirty.catatan) {
            // Simpan nilai lama terlebih dulu sebelum confirmBar mereset focusin
            const prevVal = selectPrev[id] !== undefined ? selectPrev[id] : selectStable[id];
            const okBoth = await confirmBar('Ada isian Absensi dan Catatan Wali yang belum disimpan. Ganti target absensi sekarang?', 'Tinggalkan');
            if (!okBoth) {
              if (prevVal !== undefined && prevVal !== '') { e.target.value = prevVal; selectPrev[id] = prevVal; selectStable[id] = prevVal; }
              return;
            }
            const oldKey = draftPrevKey[otherKey] !== undefined ? draftPrevKey[otherKey] : draftPrevKey[activeKey];
            draftDirty.absen = false; draftDirty.catatan = false;
            draftStore('absen', oldKey); draftStore('catatan', oldKey);
            delete draftPrevKey.absen; delete draftPrevKey.catatan;
            draftPaintIndicator('absen');
          } else {
            if (!(await draftConfirmLeave(activeKey, 'Ganti target absensi sekarang?', e.target))) { return; }
            if (!(await draftConfirmLeave(otherKey, 'Ganti target absensi sekarang?', e.target))) { return; }
          }
          delete selectPrev[id];
          selectRemember($('#a-kelas')); selectRemember($('#a-sem')); selectRemember($('#a-thn'));
          if (activeAbsenTab === 'catatan') { await loadCatatanWali(); draftSetBaseline('catatan'); draftOfferRestore('catatan'); }
          else { await loadAbsen(); draftSetBaseline('absen'); draftOfferRestore('absen'); }
        }
      }
      if (id === 'e-kelas' || id === 'e-sem' || id === 'e-thn') {
        if (userGesture) {
          if (!(await draftConfirmLeave('ekstra', 'Ganti target ekstrakurikuler sekarang?', e.target))) { return; }
          delete selectPrev[id];
          selectRemember($('#e-kelas')); selectRemember($('#e-sem')); selectRemember($('#e-thn'));
          await loadEkstra();
        }
      }
      if (id === 'th-kelas' || id === 'th-sem' || id === 'th-thn') {
        if (userGesture) {
          if (!(await draftConfirmLeave('tahfidz', 'Ganti kelas tahfidz sekarang?', e.target))) { return; }
          delete selectPrev[id];
          selectRemember($('#th-kelas')); selectRemember($('#th-sem')); selectRemember($('#th-thn'));
          await loadTahfidz();
        }
      }
      if (id === 'k-kelas' || id === 'k-sem' || id === 'k-thn') {
        if (userGesture) {
          if (!(await draftConfirmLeave('kokurikuler', 'Ganti kelas/periode kokurikuler sekarang?', e.target))) { return; }
          delete selectPrev[id];
          selectRemember($('#k-kelas')); selectRemember($('#k-sem')); selectRemember($('#k-thn'));
          resetKokurikulerForm();
          await loadKokurikuler();
          draftSetBaseline('kokurikuler');
          draftOfferRestore('kokurikuler');
        }
      }
      if (id === 'topbar-role-select' && userGesture) handleTopbarRoleChange(e.target);
      if (id === 'k-kegiatan-select') {
        if (userGesture && !(await draftConfirmLeave('kokurikuler', 'Ganti kegiatan kokurikuler sekarang?', e.target))) { return; }
        delete selectPrev[id];
        renderKokurikulerScoreTable(); applyReadOnlyContainer('#k-table');
        selectRemember($('#k-kegiatan-select'));
        draftSetBaseline('kokurikuler');
        draftOfferRestore('kokurikuler');
      }
      // Guard sama seperti halaman lain: preselect boot tidak boleh memicu
      // muat daftar siswa halaman rapor yang belum dibuka (toast error saat login).
      if (id === 'r-kelas' && userGesture) {
        raporPreviewSeq++;
        CURRENT_RAPOR_DATA = null; $('#r-preview')?.classList.add('hidden'); clearPrintResult('r-print-result');
        loadSiswa(e.target.value);
      }
      if ((id === 'r-siswa' || id === 'r-jenis') && userGesture) {
        raporPreviewSeq++;
        CURRENT_RAPOR_DATA = null; $('#r-preview')?.classList.add('hidden'); clearPrintResult('r-print-result');
      }
      if ((id === 's-sem' || id === 's-thn') && userGesture) {
        if ($('#s-sem')?.value && $('#s-thn')?.value) loadStatus();
      }
      if ((id === 'c-sem' || id === 'c-thn') && userGesture) loadCapaian();
      if ((id === 'm-kelas' || id === 'm-sem' || id === 'm-thn') && userGesture) {
        monitorSeq++;
        CURRENT_MONITOR_DATA = null;
        $('#m-kpi-strip')?.classList.add('hidden');
        if ($('#m-table-head')) $('#m-table-head').replaceChildren();
        if ($('#m-table-foot')) $('#m-table-foot').replaceChildren();
        if ($('#m-table-body')) {
          $('#m-table-body').innerHTML = '<tr><td class="empty-state">Filter berubah — klik Tampilkan Leger untuk memuat data.</td></tr>';
        }
      }
      if ((id === 'ma-sem' || id === 'ma-thn') && userGesture) {
        classAvgSeq++;
        CURRENT_CLASS_AVG_DATA = null;
        if (activeMonTab === 'avg' && $('#ma-sem')?.value && $('#ma-thn')?.value) loadClassAverages();
      }
      if (id === 'ar-kelas' && userGesture) {
        archiveSeq++;
        CURRENT_ARCHIVE_DATA = null;
        $('#ar-summary')?.classList.add('hidden');
        $('#ar-table-wrap')?.classList.add('hidden');
        if ($('#ar-status')) $('#ar-status').textContent = '';
        CURRENT_ARCHIVE_RAPOR_DATA = null; $('#ar-preview')?.classList.add('hidden'); clearPrintResult('ar-print-result');
        loadArchiveStudents(e.target.value);
      }
      if (['ar-sem', 'ar-thn', 'ar-r-siswa', 'ar-jenis'].includes(id) && userGesture) {
        archiveSeq++;
        if (id === 'ar-sem' || id === 'ar-thn') {
          CURRENT_ARCHIVE_DATA = null;
          $('#ar-summary')?.classList.add('hidden');
          $('#ar-table-wrap')?.classList.add('hidden');
          if ($('#ar-status')) $('#ar-status').textContent = '';
        }
        CURRENT_ARCHIVE_RAPOR_DATA = null; $('#ar-preview')?.classList.add('hidden'); clearPrintResult('ar-print-result');
        if (id === 'ar-sem' || id === 'ar-thn') { const ak = $('#ar-kelas')?.value; if (ak) loadArchiveStudents(ak); }
      }
      if (id === 'pr-asal' || id === 'pr-tujuan') {
        $('#pr-preview')?.classList.add('hidden');
      }
      if (id === 'ak-mode') {
        const temp = e.target.value === 'temporary';
        $('#ak-temp-wrap')?.classList.toggle('hidden', !temp);
        $('#ak-btn-temp')?.classList.toggle('hidden', !temp);
        $('#ak-btn-flag')?.classList.toggle('hidden', temp);
      }
      if (id === 'bw-mode') updateWeightPreviewUi();
      if (id === 'k-narasi-program' || id === 'k-narasi-preview-level') {
        if (id === 'k-narasi-program') renderKokurikulerNarasiEditor();
        const prevBox = $('#k-narasi-preview');
        if (prevBox) prevBox.textContent = 'Klik Perbarui Pratinjau untuk melihat paragraf terbaru.';
      }
      if (id === 'pl-kelas') {
        // Isi pilihan mapel sesuai kelas terpilih (data dari getAssignmentList).
        const list = (window.__PLOT_MAPEL && window.__PLOT_MAPEL[e.target.value]) || [];
        setOptions($('#pl-mapel'), list.map(m => [m.kode, m.kode + ' — ' + m.nama]), '-Pilih Mapel-');
      }
      if (id === 'html-print-ttd') {
        const root = $('#html-print-root');
        if (root) root.classList.toggle('sig-hidden', !e.target.checked);
      }
      if (id === 'induk-kelas' && userGesture) {
        indukSeq++;
        CURRENT_JOURNEY_DATA = null; $('#induk-result')?.classList.add('hidden');
        loadIndukStudentsList();
      }
      if (id === 'induk-siswa' && userGesture) {
        indukSeq++;
        CURRENT_JOURNEY_DATA = null; $('#induk-result')?.classList.add('hidden');
      }
      if (id === 'induk-chart-mapel' && CURRENT_JOURNEY_DATA) {
        renderJourneySvgChart($('#induk-chart-area'), CURRENT_JOURNEY_DATA, e.target.value);
      }
      if (id === 'portal-period-sel' && CURRENT_PORTAL_DATA) renderPortalPeriodDetail();
      if (id === 'mp-bulk-kode') syncMapelBulkSelect();
      if (id === 'portal-chart-mapel' && CURRENT_PORTAL_DATA) {
        renderJourneySvgChart($('#portal-chart-area'), CURRENT_PORTAL_DATA, e.target.value);
      }
      if (e.target && e.target.classList && e.target.classList.contains('e-kode') && e.target.closest('#e-table')) {
        const entry = e.target.closest('.eks-entry');
        const prevEl = entry && entry.querySelector('.eks-desc-preview');
        if (prevEl) {
          const desc = getEkstraMasterDesc(e.target.value);
          prevEl.textContent = desc || (e.target.value ? '(Belum ada deskripsi standar)' : '-');
        }
      }
    });

    // Rekam nilai select SEBELUM user mengubahnya, supaya pilihan bisa
    // dikembalikan saat konfirmasi "tinggalkan form" dibatalkan.
    // Ctrl/Cmd+S = simpan form yang sedang aktif. Menyelamatkan guru dari
    // menggulir ke bawah hanya untuk menekan tombol Simpan.
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || String(e.key).toLowerCase() !== 's') return;
      if (!USER) return;
      e.preventDefault();
      draftHandleSaveShortcut();
    });

    // Rekam nilai select SEBELUM user mengubahnya, supaya pilihan bisa
    // dikembalikan saat konfirmasi "tinggalkan form" dibatalkan.
    document.addEventListener('focusin', e => {
      const el = e.target;
      if (el && el.tagName === 'SELECT' && el.id && DRAFT_SELECT_IDS.indexOf(el.id) >= 0) {
        selectPrev[el.id] = el.value;
        // Rekam kunci draft milik form yang select-nya memindahkan target,
        // supaya draft tersimpan di kunci yang BENAR saat target berpindah.
        const owners = SELECT_DRAFT_OWNER[el.id];
        (Array.isArray(owners) ? owners : [owners]).forEach(o => { if (o) draftPrevKey[o] = draftKeyOf(o); });
      }
    });

    document.addEventListener('input', e => {
      if (e.target && e.target.id === 'wb-search') renderWorkbenchBoard();
      if (e.target && e.target.id === 'c-text') updateCapaianCount('sts');
      if (e.target && e.target.id === 'c-sas-text') updateCapaianCount('sas');
      if (e.target && e.target.id === 'c-search') renderCapaianTable();
      if (e.target && e.target.id === 'w-search') renderSiswaTable();
      if (e.target && e.target.id === 'ak-search') renderAccountsTable();
      if (e.target && e.target.id === 'pl-search') renderAssignmentsTable();
      if (e.target && e.target.id === 'mp-search') renderMapelMasterTable();
      if (e.target && e.target.id === 'k-rekap-search') renderKokurikulerRekapTable();
      if (e.target && e.target.closest('#th-table')) updateTahfidzRowPreview(e.target.closest('tr[data-th-nis]'));
      if (e.target && ['bw-uh','bw-sts','bw-sas','bw-proyek'].includes(e.target.id)) updateWeightPreviewUi();
      // Draft form: tandai kotor saat ada ketikan di area form mana pun yang ber-draft.
      // (Tabel nilai punya jalurnya sendiri di bawah — sengaja tidak dobel.)
      if (e.target && e.target.id === 'ak-role-user') syncAccountEditFieldsByUsername(e.target.value);
      if (e.target && e.target.closest('#a-table') && e.target.matches('input.attendance-input')) {
        if (e.target.value === '') e.target.value = '0';
      }
      if (e.target && !e.target.closest('#n-table-area')) {
        if (e.target.closest('#c-form-box')) draftTouch('capaian');
        if (e.target.closest('#cw-table')) draftTouch('catatan');
        if (e.target.closest('#a-table')) draftTouch('absen');
        if (e.target.closest('#e-table')) draftTouch('ekstra');
        if (e.target.closest('#k-table')) draftTouch('kokurikuler');
        if (e.target.closest('#th-table')) draftTouch('tahfidz');
        if (e.target.closest('#view-siswa-form')) draftTouch('siswa');
      }
      if (e.target && e.target.closest('#n-table-area') && e.target.matches('input[type=number]')) {
        gradeDirty = true;
        e.target.classList.remove('input-invalid');
        const n = e.target.value === '' ? null : Number(e.target.value);
        if (n !== null && (!Number.isFinite(n) || n < 0 || n > 100)) e.target.classList.add('input-invalid');
        updateDirtyIndicator();
        // Hitung ulang sel Nilai Akhir baris ini dari 5 UH + STS + SAS + Proyek (bila aktif).
        const row = e.target.closest('tr[data-nis]');
        const cell = row && row.querySelector('.akhir-cell');
        if (cell) {
          const rs = extractRowScores(row);
          cell.textContent = teksAkhir(rs.vals, $('#n-sem')?.value, $('#n-thn')?.value, rs.proyek, isCurrentNilaiSasOnly(), activeNilaiMode === 'sas');
        }
        updateGradeKpiStrip();
        saveGradeDraft();
      }
    });

    document.addEventListener('click', e => {
      const navLink = e.target.closest('[data-nav]');
      if (navLink) { e.preventDefault(); nav(navLink.dataset.nav); }
      const button = e.target.closest('[data-action]');
      if (button) { e.preventDefault(); runAction(button.dataset.action, button); }
      const wbKindBtn = e.target.closest('[data-wb-kind]');
      if (wbKindBtn) {
        WORKBENCH_KIND = wbKindBtn.dataset.wbKind || 'all';
        renderWorkbenchBoard();
      }
      const raporTab = e.target.closest('#rapor-tab-active, #rapor-tab-archive, #rapor-tab-portal');
      if (raporTab) {
        switchRaporTab(raporTab.id === 'rapor-tab-archive' ? 'arsip' : raporTab.id === 'rapor-tab-portal' ? 'portal' : 'aktif');
      }
      const absTab = e.target.closest('#abs-tab-sia, #abs-tab-catatan');
      if (absTab) switchAbsenTab(absTab.id === 'abs-tab-catatan' ? 'catatan' : 'sia');
      const plotTab = e.target.closest('#plot-tab-asg, #plot-tab-mapel, #plot-tab-ekstra');
      if (plotTab) switchPlotTab(plotTab.id === 'plot-tab-mapel' ? 'mapel' : plotTab.id === 'plot-tab-ekstra' ? 'ekstra' : 'asg');
      const capTab = e.target.closest('#cap-tab-sts, #cap-tab-sas');
      if (capTab) switchCapaianTab(capTab.id === 'cap-tab-sas' ? 'sas' : 'sts');
      const nilaiDocTab = e.target.closest('#nilai-doc-sts, #nilai-doc-sas');
      if (nilaiDocTab) switchNilaiDocTab(nilaiDocTab.id === 'nilai-doc-sas' ? 'sas' : 'sts');
      const kokTab = e.target.closest('#kok-tab-kegiatan, #kok-tab-nilai, #kok-tab-rekap, #kok-tab-narasi');
      if (kokTab) switchKokTab(kokTab.id === 'kok-tab-nilai' ? 'nilai' : kokTab.id === 'kok-tab-rekap' ? 'rekap' : kokTab.id === 'kok-tab-narasi' ? 'narasi' : 'kegiatan');
      const monTab = e.target.closest('#mon-tab-leger, #mon-tab-avg, #mon-tab-capaian, #mon-tab-kaidah');
      if (monTab) switchMonTab(monTab.id === 'mon-tab-avg' ? 'avg' : monTab.id === 'mon-tab-capaian' ? 'capaian' : monTab.id === 'mon-tab-kaidah' ? 'kaidah' : 'leger');
      const siswaTab = e.target.closest('#siswa-tab-list, #siswa-tab-form, #siswa-tab-promo, #siswa-tab-portal');
      if (siswaTab) {
        switchSiswaTab(
          siswaTab.id === 'siswa-tab-form' ? 'form'
            : siswaTab.id === 'siswa-tab-promo' ? 'promo'
              : siswaTab.id === 'siswa-tab-portal' ? 'portal' : 'list'
        );
      }
      const akunTab = e.target.closest('#akun-tab-list, #akun-tab-edit, #akun-tab-reset, #akun-tab-audit');
      if (akunTab) {
        switchAkunTab(
          akunTab.id === 'akun-tab-edit' ? 'edit'
            : akunTab.id === 'akun-tab-reset' ? 'reset'
              : akunTab.id === 'akun-tab-audit' ? 'audit' : 'list'
        );
      }
      const setTab = e.target.closest('#set-tab-periode, #set-tab-sekolah, #set-tab-bobot');
      if (setTab) {
        switchSetTab(setTab.id === 'set-tab-sekolah' ? 'sekolah' : setTab.id === 'set-tab-bobot' ? 'bobot' : 'periode');
      }
    });

    // Score keyboard navigation: Enter bergerak vertikal pada kolom nilai yang sama (lewat sel terkunci).
    $('#n-table-area').addEventListener('keydown', e => {
      if (e.key !== 'Enter' || !e.target.matches('input[type=number]')) return;
      e.preventDefault();
      const row = e.target.closest('tr[data-nis]');
      if (!row) return;
      const colCls = Array.from(e.target.classList).find(c => /^(uh[1-5]|sts|sas|proyek)$/.test(c));
      if (!colCls) return;
      const rows = $$('#n-table-area tr[data-nis]');
      const curIdx = rows.indexOf(row);
      const step = e.shiftKey ? -1 : 1;
      for (let i = curIdx + step; i >= 0 && i < rows.length; i += step) {
        const target = rows[i].querySelector('input.' + colCls + ':not(:disabled)');
        if (target) { target.focus(); target.select(); return; }
      }
    });

    // Hilangkan fungsi scroll pada kolom input nilai: lepas fokus input angka saat wheel agar gulir halaman tidak mengubah nilai.
    $('#n-table-area')?.addEventListener('wheel', e => {
      const inp = e.target && e.target.closest('input[type=number], .grade-input');
      if (inp && document.activeElement === inp) inp.blur();
    }, { passive: true });
  }

  function runAction(name, button) {
    const actions = {
      login: handleLogin, logout: handleLogout, toggleSidebar, toggleDesktopSidebar, syncAppData, toggleTheme,
      switchNilaiViewManual: () => switchNilaiView('m'), switchNilaiViewUpload: () => switchNilaiView('u'),
      openMaintenanceAdminLogin, openMaintenanceSettings, cancelRolePicker, pickLoginRole,
      saveCapaian, resetCapaianForm, editCapaianRow, clearCapaianRow, autoFixCapaian, autoFixCapaianSas, copyStsToSas, toggleCapaianDone,
      saveNilaiManual, applyUhLocks, bulkUnlockUhMapel, bulkUnlockUhAll, uploadNilai, downloadGradeTemplate, restoreGradeDraft, discardGradeDraft,
      saveAbsen, saveCatatanWali, saveEkstra, copyEkstraStsToSas, addEkstraEntry, removeEkstraEntry, loadStatus, toggleAllStatusDone, toggleWaliAlert,
      downloadTahfidzTemplate, uploadTahfidzExcel, saveTahfidz,
      resetKokurikulerForm, saveKokurikulerKegiatan, selectKokurikulerAct, editKokurikulerAct, deleteKokurikulerAct,
      applyKokurikulerPreset, selectAllKokClasses, clearKokClasses,
      applyKokurikulerBshAll, generateKokurikulerDescAll, exportKokurikulerExcel, uploadKokurikulerExcel, saveKokurikulerNilai, exportKokurikulerRekapExcel,
      saveKokurikulerNarasi, loadKokurikulerNarasi, resetKokurikulerNarasi, previewKokurikulerNarasi, insertKokNarasiAspek,
      previewRapor, doPrint, bulkPrint, printHtmlRapor, bulkPrintHtmlRapor, triggerNativePrint, closeHtmlPrintModal,
      loadStudentJourney, printBukuIndukHtml, printTranskripHtml, exportStudentJourneyExcel,
      loadWaliPortalLinks, ensureWaliPortalLinks, exportWaliPortalExcel,
      loadAdminPortalLinks, ensureAdminPortalLinks, exportAdminPortalExcel,
      copyPortalLink, copyPortalWa, togglePortalActive, resetPortalToken,
      portalPrintSts, portalPrintSas, savePortalRefleksiForm,
      changePw, loadMonitoring, exportMonitoringExcel, loadClassAverages, exportClassAveragesExcel, openClassLegerFromAvg,
      loadSiswaList, saveSiswa, resetSiswaForm, editSiswa, resetAccountFlag, resetAccountTemp,
      saveUserAccount, createUserAccount, mergeUserAccounts, toggleUserActive, loadAccounts,
      genNewAccountPass, genTempResetPass,
      saveAssignment, deleteAssignment, loadProgressSummary, exportProgressExcel,
      previewPromotion, commitPromotion, promoSelectAll, promoClearAll,
      setActivePeriod, saveMaintenanceSettings, saveSchoolSettings, savePeriodWeights, loadArchive, exportArchiveExcel,
      archivePreview, archivePrint, archiveBulkPrint, archivePrintHtmlRapor, archiveBulkPrintHtmlRapor,
      loadSystemReadiness, loadSystemReadinessMonitor, loadAuditLogs,
      editMapel, resetMapelForm, saveMapel, saveMapelTampilRaporBulk, deleteMapel,
      editEkstraMaster, resetEkstraForm, saveEkstraMaster, deleteEkstraMaster,
      addEkstraMasterRule, addEkstraAdminRule, removeEkstraRuleRow, seedOfficialEkstraRules,
      resetEkstraAdminForm, saveEkstraMasterAdmin, editEkstraMasterAdmin, deleteEkstraMasterAdmin
    };
    if (actions[name]) actions[name](button);
  }

  function toggleLoginPassword() {
    const input = $('#password-input'), btn = $('#toggle-login-password');
    const show = input.type === 'password'; input.type = show ? 'text' : 'password';
    btn.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
    btn.setAttribute('aria-pressed', String(show));
    const icon = btn.querySelector('i');
    icon.classList.toggle('fa-eye', !show); icon.classList.toggle('fa-eye-slash', show);
  }

  const ROLE_UI_META = {
    'Guru Mapel': { icon: 'fa-chalkboard-teacher', desc: 'Input nilai UH/STS/SAS & deskripsi capaian mata pelajaran' },
    'Wali Kelas': { icon: 'fa-user-tie', desc: 'Absensi, ekstra, kokurikuler, tahfidz & cetak rapor' },
    'Waka Kesiswaan': { icon: 'fa-user-check', desc: 'Kelola jenis & deskripsi ekstra; pantau absensi, kokurikuler, tahfidz & buku induk' },
    'Waka Kurikulum': { icon: 'fa-chart-pie', desc: 'Pantau kelengkapan nilai, capaian, leger & progres kurikulum' },
    'Operator': { icon: 'fa-cogs', desc: 'Kelola siswa, akun, penugasan, sekolah & periode aktif' },
    'Admin': { icon: 'fa-shield-alt', desc: 'Akses penuh seluruh fitur & pengaturan sistem' }
  };
  function showRolePicker(res) {
    PENDING_ROLE_AUTH = res;
    $('#login-view')?.classList.add('hidden');
    $('#reset-view')?.classList.add('hidden');
    $('#maintenance-view')?.classList.add('hidden');
    $('#role-picker-view')?.classList.remove('hidden');
    const err = $('#rp-error');
    if (err) { err.textContent = ''; err.classList.add('hidden'); }
    const greet = $('#rp-greeting');
    if (greet) {
      greet.textContent = 'Selamat datang, ' + (res.fullName || res.username) + '. Akun Anda memiliki ' + (res.roles || []).length + ' peran aktif — pilih peran untuk sesi ini:';
    }
    const list = $('#rp-list');
    if (!list) return;
    list.replaceChildren();
    (res.roles || []).forEach((role, idx) => {
      const meta = ROLE_UI_META[role] || { icon: 'fa-id-badge', desc: 'Masuk sebagai ' + role };
      let sub = meta.desc;
      if (role === 'Wali Kelas' && res.waliKelasOf) sub = 'Wali Kelas ' + res.waliKelasOf + ' · ' + meta.desc;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rp-role-btn';
      btn.dataset.action = 'pickLoginRole';
      btn.dataset.role = role;
      btn.innerHTML =
        '<div class="rp-role-ico"><i class="fas ' + meta.icon + '" aria-hidden="true"></i></div>'
        + '<div class="rp-role-body"><div class="rp-role-name">' + esc(role) + '</div>'
        + '<div class="rp-role-sub">' + esc(sub) + '</div></div>'
        + '<i class="fas fa-arrow-right rp-role-arrow" aria-hidden="true"></i>';
      list.appendChild(btn);
      if (idx === 0) setTimeout(() => btn.focus?.(), 20);
    });
  }
  async function pickLoginRole(button) {
    const role = button?.dataset?.role || '';
    if (!role || !PENDING_ROLE_AUTH || !PENDING_ROLE_AUTH.pendingToken) return cancelRolePicker();
    const errEl = $('#rp-error');
    if (errEl) errEl.classList.add('hidden');
    const btns = $$('#rp-list .rp-role-btn');
    btns.forEach(b => { b.disabled = true; });
    try {
      const result = await api('selectLoginRole', { pendingToken: PENDING_ROLE_AUTH.pendingToken, role }, { auth: false });
      PENDING_ROLE_AUTH = null;
      $('#role-picker-view')?.classList.add('hidden');
      setSession(result.token, result.user);
      USER = result.user;
      enterApp(true);
    } catch (e) {
      if (e && e.code === 'MAINTENANCE_MODE') { showMaintenanceView(e.message); return; }
      if (errEl) { errEl.textContent = e.message; errEl.classList.remove('hidden'); }
      btns.forEach(b => { b.disabled = false; });
    }
  }
  function cancelRolePicker() {
    PENDING_ROLE_AUTH = null;
    $('#role-picker-view')?.classList.add('hidden');
    $('#login-view')?.classList.remove('hidden');
    $('#username-input')?.focus?.();
  }
  async function handleTopbarRoleChange(selectEl) {
    const nextRole = selectEl?.value || '';
    if (!USER || !nextRole || nextRole === USER.role) return;
    if ((gradeDirty || anyDraftDirty()) && !pendingSave) {
      const ok = await confirmBar('Ada perubahan atau draf yang belum disimpan. Tetap beralih ke peran ' + nextRole + '?');
      if (!ok) { selectEl.value = USER.role; return; }
    }
    showLoadingOverlay('Beralih ke peran ' + nextRole + '...');
    try {
      const result = await api('switchActiveRole', { role: nextRole });
      if (result && result.token && result.user) {
        gradeDirty = false;
        updateDirtyIndicator();
        resetAppCachesAndUi();
        setSession(result.token, result.user);
        USER = result.user;
        clearBootSnapshot?.();
        await enterApp(true, { forceFresh: true });
        toast('Peran aktif sekarang: ' + USER.role + '.', true);
      }
    } catch (e) {
      hideLoadingOverlay();
      selectEl.value = USER.role;
      if (e && e.code === 'MAINTENANCE_MODE') showMaintenanceView(e.message);
      else toast((e && e.message) || 'Gagal mengganti peran aktif.', false);
    }
  }

  async function handleLogin() {
    const username = $('#username-input').value.trim();
    const password = $('#password-input').value;
    $('#login-error').classList.add('hidden');
    if (!username || !password) { $('#login-error').textContent = 'Isi username dan password.'; $('#login-error').classList.remove('hidden'); return; }
    const button = $('[data-action="login"]'); setBusy(button, true, 'Memeriksa…');
    try {
      const result = await api('login', { username, password }, { auth: false });
      if (result && result.resetRequired) {
        resetUsername = result.username;   // input username dihapus dari form (Tahap 12)
        $('#reset-view').classList.remove('hidden');
        $('#login-view').classList.add('hidden');
      } else if (result && result.roleSelectionRequired && result.pendingToken && Array.isArray(result.roles)) {
        showRolePicker(result);
      } else if (result && result.token && result.user) {
        setSession(result.token, result.user); USER = result.user; enterApp(true);
      } else throw new Error('Respons login tidak lengkap.');
    } catch (e) {
      if (e && e.code === 'MAINTENANCE_MODE') { showMaintenanceView(e.message); return; }
      $('#login-error').textContent = e.message; $('#login-error').classList.remove('hidden');
    } finally { setBusy(button, false); }
  }

  async function submitPasswordReset() {
    const username = resetUsername;   // diambil dari state, bukan input yang sudah dihapus
    const oldPassword = $('#reset-old-password').value;
    const newPassword = $('#reset-new-password').value;
    const confirmPassword = $('#reset-confirm-password').value;
    const status = $('#reset-status');
    if (!username || !oldPassword || !newPassword || !confirmPassword) { status.textContent = 'Lengkapi semua kolom.'; return; }
    if (newPassword !== confirmPassword) { status.textContent = 'Konfirmasi password tidak cocok.'; return; }
    if (newPassword.length < 10) { status.textContent = 'Password baru minimal 10 karakter.'; return; }
    const button = $('#reset-submit'); setBusy(button, true, 'Mengubah password…');
    try {
      const result = await api('resetPassword', { username, oldPassword, newPassword }, { auth: false });
      if (result && result.roleSelectionRequired && result.pendingToken && Array.isArray(result.roles)) {
        $('#reset-view').classList.add('hidden');
        showRolePicker(result);
        return;
      }
      setSession(result.token, result.user); USER = result.user; enterApp(true);
    } catch (e) { status.textContent = e.message; }
    finally { setBusy(button, false); }
  }

  let loggingOut = false;   // tombol logout bisa diklik ganda sebelum reload
  async function handleLogout() {
    if (loggingOut) return;
    // Keluar dengan nilai belum disimpan = hilang diam-diam. Samakan dengan nav().
    if (gradeDirty || anyDraftDirty()) {
      const ok = await confirmBar('Ada isian yang belum disimpan. Keluar sekarang?');
      if (!ok) return;
    }
    loggingOut = true;
    try { if (isAuthenticated()) await api('logout', {}, { timeout: 10000 }); }
    catch (_) { /* hapus token lokal walau server tak terjangkau */ }
    clearSession(); USER = null; DATA = {};
    location.reload();
  }

  /**
   * Masuk ke aplikasi + muat data awal, dengan layar progres bertahap.
   * Urutan: MUNGKIN dapat `initial` (sesi sudah divalidasi) → getInitialData →
   * getDashboardStats → SEMUA DATA SIAP → baru paint shell. Dengan begitu
   * dashboard tidak pernah menampilkan angka 0 dan #loader tidak berkedip.
   * @param {boolean} [validated] true bila sesi sudah divalidasi (langkah 1 dilewati)
   * @returns {Promise<boolean>} false bila gagal (login ditampilkan lagi / retry)
   */
  function isTeacherRole(user) {
    return !!(user && (user.role === 'Guru Mapel' || user.role === 'Wali Kelas'));
  }
  function isReadOnlyRole(user) {
    return !!(user && user.role === 'Waka Kesiswaan');
  }
  function isSikapEnabled() {
    return !(DATA && DATA.settings && DATA.settings.enablePenilaianSikap === 'false');
  }
  function isKokurikulerEnabled() {
    return !(DATA && DATA.settings && DATA.settings.enableKokurikuler === 'false');
  }
  function todayJakartaYmd() {
    return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  }
  function getActiveAssessmentPhase() {
    const s = (DATA && DATA.settings) || {};
    const mode = String(s.periodePenilaianMode || 'AUTO').trim().toUpperCase();
    if (mode === 'STS') return 'sts';
    if (mode === 'SAS') return 'sas';
    if (DATA && DATA.faseAktif && (DATA.faseAktif.phase === 'sts' || DATA.faseAktif.phase === 'sas') && DATA.faseAktif.mode === mode) {
      return DATA.faseAktif.phase;
    }
    const aktif = (DATA && DATA.periode && DATA.periode.aktif) || null;
    if (!aktif) return 'sts';
    const rawDate = aktif.semester === 'Genap' ? s.tanggalRaporStsGenap : s.tanggalRaporStsGanjil;
    const stsYmd = toInputDateYmd(rawDate);
    if (!stsYmd) return 'sts';
    return todayJakartaYmd() > stsYmd ? 'sas' : 'sts';
  }
  function normalizeMapelTampilRapor(val) {
    const raw = String(val === undefined || val === null ? '' : val).trim().toUpperCase();
    if (raw === 'STS' || raw === 'HANYA STS') return 'STS';
    if (raw === 'SAS' || raw === 'HANYA SAS') return 'SAS';
    return 'SEMUA';
  }
  function mapelMatchesPhase(tampilRapor, phase) {
    const tr = normalizeMapelTampilRapor(tampilRapor);
    const p = String(phase || '').trim().toLowerCase();
    if (tr === 'STS') return p === 'sts';
    if (tr === 'SAS') return p === 'sas';
    return true;
  }
  function mapelMatchesJenisRapor(tampilRapor, jenisRapor) {
    const jr = String(jenisRapor || '').trim();
    if (jr === 'Tengah Semester') return mapelMatchesPhase(tampilRapor, 'sts');
    if (jr === 'Akhir Semester') return mapelMatchesPhase(tampilRapor, 'sas');
    return true;
  }
  function mapelTampilLabel(tampilRapor) {
    const tr = normalizeMapelTampilRapor(tampilRapor);
    return tr === 'STS' ? 'Hanya STS' : tr === 'SAS' ? 'Hanya SAS' : 'STS & SAS';
  }
  function getMapelMetaClient(kelas, kode) {
    const k = String(kelas || '').trim(), kd = String(kode || '').trim();
    return (DATA && DATA.mapel || []).find(m => String(m.kode) === kd && (String(m.kelas) === k || String(m.kelas) === 'ALL'))
      || (DATA && DATA.mapel || []).find(m => String(m.kode) === kd)
      || null;
  }
  function isCurrentNilaiSasOnly() {
    if (activeNilaiMode !== 'sas') return false;
    const k = (nLastFilters && nLastFilters.k) || $('#n-kelas')?.value || '';
    const m = (nLastFilters && nLastFilters.m) || $('#n-mapel')?.value || '';
    const meta = getMapelMetaClient(k, m);
    return !!(meta && normalizeMapelTampilRapor(meta.tampilRapor) === 'SAS');
  }
  function syncPhaseMenus() {
    const phase = getActiveAssessmentPhase();
    const isSas = phase === 'sas';
    activeCapaianTab = phase;
    activeNilaiMode = phase;
    $('#cap-tab-sts')?.classList.toggle('hidden', isSas);
    $('#cap-tab-sas')?.classList.toggle('hidden', !isSas);
    $('#nilai-doc-sts')?.classList.toggle('hidden', isSas);
    $('#nilai-doc-sas')?.classList.toggle('hidden', !isSas);
    if ($('#c-kelas')?.value) updateSubjects($('#c-kelas').value, 'c-mapel');
    if ($('#n-kelas')?.value) updateSubjects($('#n-kelas').value, 'n-mapel');
    return phase;
  }
  function isPageReadOnly(pageId, user) {
    const u = user || USER;
    if (!u) return true;
    if (u.role === 'Waka Kesiswaan') return true;
    if (u.role === 'Admin') {
      return ['p-capaian', 'p-nilai', 'p-absen', 'p-ekstra', 'p-tahfidz', 'p-kokurikuler'].includes(pageId);
    }
    if (pageId === 'p-tahfidz') return u.role !== 'Wali Kelas';
    if (pageId === 'p-kokurikuler') return u.role !== 'Waka Kurikulum' && u.role !== 'Wali Kelas';
    return false;
  }
  function isKokWaka() { return !!(USER && USER.role === 'Waka Kurikulum'); }
  function isKokWalas() { return !!(USER && USER.role === 'Wali Kelas'); }
  function applyPageReadOnlyUi(pageId) {
    const el = document.getElementById(pageId);
    const ro = isPageReadOnly(pageId, USER);
    if (el) el.classList.toggle('page-readonly', ro);
    if (pageId === 'p-kokurikuler' && el) {
      el.classList.toggle('is-waka-kurikulum', isKokWaka());
      el.classList.toggle('is-kok-walas', isKokWalas());
      if (isKokWalas() && USER && USER.waliKelasOf && $('#k-kelas')) {
        $('#k-kelas').value = USER.waliKelasOf;
      }
    }
    if (pageId === 'p-capaian') {
      const box = $('#c-ro-notice');
      if (box) {
        if (ro && USER && USER.role === 'Admin') {
          box.textContent = 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
      ['#c-text', '#c-sas-text'].forEach(sel => { const inp = $(sel); if (inp) inp.disabled = ro; });
    }
    if (pageId === 'p-nilai') {
      const box = $('#n-ro-notice');
      if (box) {
        if (ro && USER && USER.role === 'Admin') {
          box.textContent = 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
      if (ro) switchNilaiView('m');
    }
    if (pageId === 'p-absen') {
      const box = $('#a-ro-notice');
      if (box) {
        if (ro && USER) {
          box.textContent = 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
      const sikapOn = isSikapEnabled();
      if ($('#abs-tab-catatan')) $('#abs-tab-catatan').textContent = sikapOn ? 'Sikap & Catatan Wali' : 'Catatan Wali & Keputusan';
      const cwBtn = $('[data-action="saveCatatanWali"]');
      if (cwBtn) cwBtn.innerHTML = '<i class="fas fa-save mr-2" aria-hidden="true"></i> ' + (sikapOn ? 'Simpan Sikap &amp; Catatan' : 'Simpan Catatan &amp; Keputusan');
    }
    if (pageId === 'p-tahfidz') {
      const box = $('#t-ro-notice');
      if (box) {
        if (ro && USER) {
          box.textContent = 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
    }
    if (pageId === 'p-kokurikuler') {
      const box = $('#k-ro-notice');
      if (box) {
        if (ro && USER) {
          box.textContent = 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
    }
    if (pageId === 'p-ekstra') {
      const box = $('#e-ro-notice');
      if (box) {
        if (ro && USER) {
          box.textContent = (USER.role === 'Admin' || USER.role === 'Waka Kesiswaan')
            ? 'Mode Baca Saja pada daftar nilai siswa di bawah (hanya Wali Kelas yang mengisi nilai siswa).'
            : 'Mode Baca Saja';
          box.classList.remove('hidden');
        } else {
          box.classList.add('hidden');
        }
      }
    }
  }
  function getBtqCodes() {
    const raw = (DATA && DATA.settings && DATA.settings.btqMapelCodes) || 'BTQ';
    return new Set(String(raw).split(/[,;\s]+/).map(s => s.trim().toUpperCase()).filter(Boolean));
  }
  function isBtqMapelEntry(m) {
    if (!m) return false;
    const codes = getBtqCodes();
    const k = String(m.kode || m || '').trim().toUpperCase();
    const n = String(m.nama || '').trim().toLowerCase();
    return (k && codes.has(k)) || n.includes('baca tulis al-qur') || n.includes('baca tulis al qur');
  }
  function isBtqKode(kode) {
    return !!(kode && getBtqCodes().has(String(kode).trim().toUpperCase()));
  }
  function hasBtqAssignment() {
    return (DATA.mapel || []).some(isBtqMapelEntry);
  }
  function getUserRolesList(user) {
    if (!user) return [];
    if (Array.isArray(user.roles) && user.roles.length) return user.roles;
    if (Array.isArray(user.availableRoles) && user.availableRoles.length) return user.availableRoles;
    return user.role ? [user.role] : [];
  }
  function saveBootCache() {
    if (USER && DATA && Array.isArray(DATA.kelas) && typeof setBootSnapshot === 'function') {
      setBootSnapshot({ user: USER, data: DATA, stats: LAST_STATS });
    }
  }
  function updateMaintenanceBannerUi() {
    const banner = $('#mnt-admin-banner');
    if (!banner) return;
    const isAdminOrOp = !!(USER && (USER.role === 'Admin' || USER.role === 'Operator'));
    const mntActive = Boolean(DATA && DATA.settings && DATA.settings.maintenanceMode === 'true');
    banner.classList.toggle('hidden', !(isAdminOrOp && mntActive));
  }
  function updateIdentityUi() {
    if (!USER) return;
    const name = USER.fullName || USER.username;
    const avatarUrl = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(name) + '&background=FFFFFF&color=D40D15&bold=true';
    $('#dash-greeting-name').textContent = name;
    if ($('#sidebar-user-name')) $('#sidebar-user-name').textContent = name;
    if ($('#sidebar-user-role')) $('#sidebar-user-role').textContent = USER.role;
    if ($('#sidebar-user-avatar')) $('#sidebar-user-avatar').src = avatarUrl;
    if ($('#sidebar-pass-btn')) $('#sidebar-pass-btn').setAttribute('aria-label', 'Ganti password akun ' + name);
    const roles = getUserRolesList(USER);
    const wrap = $('#role-switch-wrap'), sel = $('#topbar-role-select');
    if (wrap && sel) {
      if (roles.length > 1) {
        setOptions(sel, roles.map(r => [r, r]), false);
        sel.value = USER.role;
        wrap.classList.remove('hidden');
      } else {
        wrap.classList.add('hidden');
      }
    }
    $('#app-view')?.classList.toggle('role-readonly', isReadOnlyRole(USER));
    updateMaintenanceBannerUi();
  }

  /**
   * Ambil paket bootstrap (`user`, `initial`, `stats`) dalam 1 round-trip `getBootData`.
   * Fallback otomatis ke 3 endpoint lama jika backend GAS belum diperbarui (`UNKNOWN_ACTION`).
   */
  async function fetchBootPayload(validated, onStage) {
    const step = typeof onStage === 'function' ? onStage : () => {};
    if (!bootLegacyFallback) {
      step(validated ? 'initial' : 'session', 'Memuat data aplikasi...');
      try {
        const res = await api('getBootData', {}, { timeout: 20000, silent: true });
        if (res && res.user && res.initial) {
          step('dashboard', 'Menyiapkan tampilan...');
          return res;
        }
      } catch (e) {
        if (e && e.code === 'UNKNOWN_ACTION') bootLegacyFallback = true;
        else throw e;
      }
    }
    let user = USER;
    if (!validated || !user) {
      step('session', 'Memeriksa sesi login...');
      user = await api('validateSession', {}, { timeout: 15000, silent: true });
    }
    step('initial', 'Memuat data awal kelas, mapel & periode...');
    const initial = await api('getInitialData', {}, { silent: true });
    step('dashboard', 'Menyiapkan dashboard...');
    let stats = null;
    if (!isTeacherRole(user)) {
      try { stats = await api('getDashboardStats', {}, { silent: true }); }
      catch (e) { if (e && (e.code === 'AUTH_EXPIRED' || e.code === 'AUTH_REQUIRED')) throw e; }
    }
    return { user, initial, stats };
  }

  async function enterApp(validated, opts) {
    const forceFresh = !!(opts && opts.forceFresh);
    const snap = (!validated && !forceFresh && typeof getBootSnapshot === 'function') ? getBootSnapshot() : null;
    if (snap && snap.user && snap.data) {
      // Fast-path saat refresh page: langsung render dari sessionStorage (<50 ms),
      // lalu validasi sesi & sinkronisasi data terbaru secara diam-diam di latar belakang.
      USER = snap.user;
      DATA = snap.data;
      LAST_STATS = snap.stats || null;
      applyPeriods();
      paintApp(LAST_STATS);
      bootDone();
      revalidateBootInBackground();
      return true;
    }
    const runId = ++activeBootId;
    bootStart(validated, runId);
    return bootRun(validated, runId);
  }
  async function bootRun(validated, runId) {
    bootCurrentStep = validated ? 'initial' : 'session';
    if (!validated) bootStep('session', 'active');
    else bootStep('session', 'done');
    try {
      const res = await fetchBootPayload(validated, (stage, msg) => {
        if (runId !== activeBootId) return;
        bootCurrentStep = stage;
        if (stage === 'initial' && !validated) bootStep('session', 'done');
        if (stage === 'dashboard') {
          if (!validated) bootStep('session', 'done');
          bootStep('initial', 'done');
        }
        bootStep(stage, 'active');
        if (msg) setLoadingStatus(msg);
      });
      if (runId !== activeBootId) return false;
      USER = res.user;
      setSession(window.ERAPOR.getToken(), USER);
      DATA = res.initial;
      LAST_STATS = res.stats || null;
      applyPeriods();
      bootStep('dashboard', 'done');
      setLoadingStatus('Menampilkan aplikasi...');
      saveBootCache();
      paintApp(LAST_STATS);
      bootDone();
      return true;
    } catch (e) {
      if (runId !== activeBootId) return false;
      if (e && e.code === 'MAINTENANCE_MODE') {
        clearSession(); bootDone(); showMaintenanceView(e.message); return false;
      }
      if (e.code === 'AUTH_EXPIRED' || e.code === 'AUTH_REQUIRED') {
        clearSession(); bootDone(); resetSessionExpired(e); return false;
      }
      // Kegagalan jaringan/CORS → overlay ditutup, #boot-view tampil dengan tombol Coba lagi.
      bootStep(bootCurrentStep, 'error');
      bootFail(e.message || 'Gagal memuat data. Periksa koneksi.', () => enterApp(validated, { forceFresh: true }));
      return false;
    }
  }
  /** Validasi sesi & sinkronkan data master diam-diam tanpa memblokir UI setelah fast-boot. */
  function currentActivePageId() {
    return document.querySelector('.page-section:not(.hidden)')?.id || '';
  }
  async function revalidateBootInBackground() {
    if (bgSyncRunning || !isAuthenticated()) return;
    bgSyncRunning = true;
    const tokenBefore = window.ERAPOR.getToken ? window.ERAPOR.getToken() : '';
    try {
      const res = await fetchBootPayload(false);
      const tokenNow = window.ERAPOR.getToken ? window.ERAPOR.getToken() : '';
      if (!USER || !isAuthenticated() || tokenNow !== tokenBefore) return;
      const prevUserJson = JSON.stringify(USER);
      const prevDataJson = JSON.stringify(DATA);
      USER = res.user;
      setSession(tokenNow, USER);
      DATA = res.initial;
      if (res.stats !== undefined) LAST_STATS = res.stats;
      saveBootCache();
      if (prevUserJson !== JSON.stringify(USER)) {
        updateIdentityUi();
        if (JSON.parse(prevUserJson).role !== USER.role) renderSidebarMenuOnly(USER.role);
      }
      if (prevDataJson !== JSON.stringify(DATA) && !gradeDirty) {
        const curPage = currentActivePageId();
        applyPeriods();
        syncPhaseMenus();
        renderSidebarMenuOnly(USER.role);
        popDrops(true);
        promotionOptions();
        if (curPage) applyPageReadOnlyUi(curPage);
        if (curPage === 'p-pengaturan') populateSettingsAndWeightForms();
      }
      if (LAST_STATS && !isTeacherRole(USER)) renderDashStats(LAST_STATS);
    } catch (e) {
      if (e && e.code === 'MAINTENANCE_MODE') handleMaintenanceMode(e);
      // Sesi expired ditangani api.js (onSessionExpired); error jaringan sementara diabaikan.
    } finally {
      bgSyncRunning = false;
    }
  }
  /** Tombol topbar: segarkan data master, periode aktif & statistik langsung dari server. */
  async function syncAppData(button) {
    const btn = button || $('#btn-sync-data');
    const icon = btn?.querySelector('i');
    if (btn) btn.disabled = true;
    if (icon) icon.classList.add('fa-spin');
    try {
      const res = await fetchBootPayload(false);
      if (!isAuthenticated()) return;
      USER = res.user;
      setSession(window.ERAPOR.getToken(), USER);
      DATA = res.initial;
      LAST_STATS = res.stats !== undefined ? res.stats : LAST_STATS;
      const curPage = currentActivePageId();
      updateIdentityUi();
      applyPeriods();
      syncPhaseMenus();
      renderSidebarMenuOnly(USER.role);
      popDrops(true);
      promotionOptions();
      if (curPage) applyPageReadOnlyUi(curPage);
      if (curPage === 'p-pengaturan') populateSettingsAndWeightForms();
      if (LAST_STATS && !isTeacherRole(USER)) renderDashStats(LAST_STATS);
      saveBootCache();
      toast('Data master dan periode berhasil disegarkan.', true);
    } catch (e) {
      if (e && e.code === 'MAINTENANCE_MODE') { handleMaintenanceMode(e); return; }
      if (!(e && (e.code === 'AUTH_EXPIRED' || e.code === 'AUTH_REQUIRED'))) {
        toast((e && e.message) || 'Gagal menyegarkan data.', false);
      }
    } finally {
      if (btn) btn.disabled = false;
      if (icon) icon.classList.remove('fa-spin');
    }
  }
  /** Tampilan shell hanya setelah data awal lengkap. */
  function paintApp(stats) {
    $('#login-view').classList.add('hidden'); $('#reset-view')?.classList.add('hidden');
    $('#role-picker-view')?.classList.add('hidden'); $('#maintenance-view')?.classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    syncTabWidgets();   // tabindex awal + tautan tab↔panel sebelum user menyentuh tab
    updateIdentityUi();
    try {
      if (localStorage.getItem('erapor_sidebar_collapsed') === '1') $('#sidebar')?.classList.add('collapsed');
    } catch (_) {}
    $('#dash-progress')?.classList.toggle('hidden', !(USER.role === 'Waka Kurikulum' || USER.role === 'Admin'));
    const isTeacher = isTeacherRole(USER);
    $('#dash-stats')?.classList.toggle('hidden', isTeacher);
    $('#dash-workbench')?.classList.toggle('hidden', !isTeacher);
    if (!isTeacher) $('#dash-wali-alert')?.classList.add('hidden');
    $('#induk-result')?.classList.add('hidden');
    $('#r-preview')?.classList.add('hidden');
    $('#ar-preview')?.classList.add('hidden');
    activeRaporTab = 'aktif';
    activeAbsenTab = 'sia';
    activePlotTab = 'asg';
    const curPhase = syncPhaseMenus();
    activeCapaianTab = curPhase;
    activeNilaiMode = curPhase;
    activeKokTab = 'kegiatan';
    activeMonTab = 'leger';
    activeSiswaTab = 'list';
    activeAkunTab = 'list';
    activeSetTab = 'periode';
    ['p-capaian', 'p-nilai', 'p-absen', 'p-ekstra', 'p-tahfidz', 'p-kokurikuler'].forEach(applyPageReadOnlyUi);
    $('#rapor-tablist')?.classList.toggle('hidden', ARCHIVE_HIDDEN);
    popDrops();
    skipNextInitialDashLoad = !!(stats && !isTeacher);
    buildMenu(USER.role);
    if (stats) renderDashStats(stats);
    schedulePrefetch();
  }
  function renderDashStats(s) {
    if (!s) return;
    LAST_STATS = s;
    $('#dash-siswa').textContent = s.siswa; $('#dash-kelas').textContent = s.kelas;
    $('#dash-mapel').textContent = s.mapel; $('#dash-nilai').textContent = s.nilai;
    saveBootCache();
  }

  /**
   * Tahap 11: panen data baca murni di latar belakang, mengikuti MENU role.
   *
   * Kunci: payload dibaca dari DOM yang SAMA seperti saat halaman dibuka, jadi
   * key cache identik → buka tab sungguhan tinggal pakai isi cache. Tanpa
   * `await`, tanpa spinner, kegagalan senyap (sengaja — prefetch di boot tak
   * boleh menampilkan toast). Bukan `getDataNilaiInput`/`getAbsensiSiswa`/
   * `getNilaiEkstra`: nilai & absensi TIDAK pernah di-cache (nilai basi
   * mengundang user mengedit data yang sudah berubah).
   */
  function schedulePrefetch() {
    const idle = window.requestIdleCallback || (fn => setTimeout(fn, 200));
    idle(() => {
      if (!USER) return;                       // logout menyusul → jangan apa-apakan
      const menu = getAllowedMenuItems(USER);
      const has = id => menu.some(m => m[0] === id);
      const silent = { silent: true };
      const fire = (action, payload) => {
        try { api(action, payload, silent).catch(() => {}); } catch (_) { /* abaikan */ }
      };
      // Status Nilai — Admin / Guru Mapel / Wali Kelas / Waka.
      if (has('p-status')) {
        const sem = $('#s-sem')?.value, thn = $('#s-thn')?.value;
        if (sem && thn) fire('getUploadStatus', { semester: sem, tahunAjaran: thn });
      }
      // Akun & Penugasan + Data Siswa — memuat 1 respons untuk 2 halaman.
      if (has('p-akun') || has('p-plotting')) fire('getAssignmentList', {});
      if (has('p-siswa')) fire('getSiswaList', { kelas: ($('#w-kelas')?.value || '') });
      // Rekap progres + tracking Capaian + leger — hanya Admin & Waka Kurikulum.
      if (has('p-monitor')) {
        const s = $('#sum-sem')?.value, t = $('#sum-thn')?.value;
        if (s && t) fire('getProgressSummary', { semester: s, tahunAjaran: t });
        fire('getCapaianTracking', {});
        const mk = $('#m-kelas')?.value, ms = $('#m-sem')?.value, mt = $('#m-thn')?.value;
        if (mk && ms && mt) fire('getMonitoringData', { kelas: mk, semester: ms, tahun: mt });
      }
    });
  }

  // -------------------------------------------------------------- Navigation
  const MENUS = {
    // Tahap 12: 'p-rapor' HANYA di Wali Kelas — server menolak role lain
    // (assertReportAccess_). Menu Admin & Guru Mapel tanpa Rapor.
    'Guru Mapel': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-capaian','fas fa-book','Input Capaian'],
      ['p-nilai','far fa-file-alt','Input Nilai'], ['p-status','fas fa-chart-line','Status Nilai']
    ],
    'Wali Kelas': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-absen','fas fa-user-clock','Absensi & Sikap'],
      ['p-ekstra','fas fa-running','Ekstrakurikuler'], ['p-tahfidz','fas fa-quran','Capaian Tahfidz'],
      ['p-kokurikuler','fas fa-compass','Kokurikuler'], ['p-status','fas fa-chart-line','Status Nilai'],
      ['p-rapor','fas fa-print','Rapor'], ['p-induk','fas fa-book-open','Buku Induk & Transkrip']
    ],
    'Waka Kesiswaan': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-absen','fas fa-user-clock','Absensi & Sikap'],
      ['p-ekstra','fas fa-running','Ekstrakurikuler'], ['p-tahfidz','fas fa-quran','Capaian Tahfidz'],
      ['p-kokurikuler','fas fa-compass','Kokurikuler'], ['p-status','fas fa-chart-line','Status Nilai'],
      ['p-induk','fas fa-book-open','Buku Induk & Transkrip']
    ],
    'Admin': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-capaian','fas fa-book','Input Capaian'],
      ['p-nilai','far fa-file-alt','Input Nilai'], ['p-absen','fas fa-user-clock','Absensi & Sikap'],
      ['p-ekstra','fas fa-running','Ekstrakurikuler'], ['p-tahfidz','fas fa-quran','Capaian Tahfidz'],
      ['p-kokurikuler','fas fa-compass','Kokurikuler'], ['p-status','fas fa-chart-line','Status Nilai'],
      ['p-siswa','fas fa-user-graduate','Data Siswa'], ['p-akun','fas fa-user-shield','Akun & Reset'],
      ['p-plotting','fas fa-diagram-project','Penugasan'], ['p-pengaturan','fas fa-sliders-h','Sekolah & Periode'],
      ['p-monitor','fas fa-chart-pie','Pantau Kelengkapan'], ['p-induk','fas fa-book-open','Buku Induk & Transkrip']
    ],
    'Operator': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-siswa','fas fa-user-graduate','Data Siswa'],
      ['p-akun','fas fa-user-shield','Akun & Reset'], ['p-plotting','fas fa-diagram-project','Penugasan'],
      ['p-pengaturan','fas fa-sliders-h','Sekolah & Periode'],
      ['p-rapor','fas fa-print','Rapor'], ['p-induk','fas fa-book-open','Buku Induk & Transkrip']
    ],
    'Waka Kurikulum': [
      ['p-dashboard','fas fa-home','Dashboard'], ['p-kokurikuler','fas fa-compass','Kokurikuler'],
      ['p-status','fas fa-chart-line','Status Nilai'], ['p-monitor','fas fa-chart-pie','Pantau Kelengkapan'],
      ['p-induk','fas fa-book-open','Buku Induk & Transkrip']
    ]
  };
  /**
   * Arsip rapor DISEMBUNYIKAN sementara (Tahap 12): roster diambil dari
   * `Data Siswa` SEKARANG sehingga nama siswa tahun lama bisa salah. Aksi
   * `getArchiveNilai` di server TIDAK dihapus — kembalikan nilai ini ke false
   * untuk menampilkan tab Arsip lagi (bugnya tetap harus diperbaiki dulu).
   */
  const ARCHIVE_HIDDEN = false;
  const PORTAL_MENU_HIDDEN = true;
  const GOOGLE_DOCS_TEMPLATE_HIDDEN = true;
  const BULK_PRINT_HIDDEN = true;
  const KOK_FORM_HIDDEN = true;
  const KOK_NARASI_TAB_HIDDEN = true;
  const MENU_GROUP_BY_PAGE = {
    'p-dashboard': 'Menu Utama',
    'p-capaian': 'Penilaian & Rapor',
    'p-nilai': 'Penilaian & Rapor',
    'p-absen': 'Penilaian & Rapor',
    'p-ekstra': 'Penilaian & Rapor',
    'p-tahfidz': 'Penilaian & Rapor',
    'p-kokurikuler': 'Penilaian & Rapor',
    'p-rapor': 'Penilaian & Rapor',
    'p-status': 'Pemantauan',
    'p-monitor': 'Pemantauan',
    'p-induk': 'Pemantauan',
    'p-siswa': 'Administrasi',
    'p-akun': 'Administrasi',
    'p-plotting': 'Administrasi',
    'p-pengaturan': 'Administrasi',
    'p-pass': 'Pengaturan'
  };
  function getAllowedMenuItems(userOrRole) {
    const user = typeof userOrRole === 'string' ? (USER && USER.role === userOrRole ? USER : { role: userOrRole }) : (userOrRole || USER);
    const role = user && user.role;
    let base = (MENUS[role] || [['p-dashboard','fas fa-home','Dashboard'], ['p-pass','fas fa-key','Pengaturan Akun']]).slice();
    if (!isKokurikulerEnabled()) {
      base = base.filter(m => m[0] !== 'p-kokurikuler');
    }
    if (role === 'Guru Mapel' && hasBtqAssignment() && !base.some(m => m[0] === 'p-tahfidz')) {
      const idx = base.findIndex(m => m[0] === 'p-nilai');
      base.splice(idx >= 0 ? idx + 1 : base.length, 0, ['p-tahfidz', 'fas fa-quran', 'Capaian Tahfidz']);
    }
    return base;
  }
  function renderSidebarMenuOnly(role) {
    const items = getAllowedMenuItems(role);
    const sidebarMenu = $('#sidebar-menu');
    if (sidebarMenu) {
      sidebarMenu.replaceChildren();
      let currentGroup = '';
      let currentUl = null;
      items.forEach(([id, icon, title]) => {
        const grp = MENU_GROUP_BY_PAGE[id] || 'Menu Utama';
        if (grp !== currentGroup) {
          currentGroup = grp;
          const lbl = document.createElement('div');
          lbl.className = 'nav-group-label';
          lbl.textContent = grp;
          sidebarMenu.appendChild(lbl);
          currentUl = document.createElement('ul');
          sidebarMenu.appendChild(currentUl);
        }
        const li = document.createElement('li');
        const button = document.createElement('button');
        button.type = 'button'; button.id = 'link-' + id; button.dataset.nav = id;
        button.className = 'nav-item';
        button.title = title;
        button.innerHTML = '<i class="' + icon + '" aria-hidden="true"></i><span>' + esc(title) + '</span>';
        li.appendChild(button);
        currentUl.appendChild(li);
      });
    }
    const visiblePage = $('.page-section:not(.hidden)')?.id;
    if (visiblePage && $('#link-' + visiblePage)) {
      $('#link-' + visiblePage).classList.add('active-nav');
      $('#link-' + visiblePage).setAttribute('aria-current', 'page');
    }
  }
  function buildMenu(role) {
    renderSidebarMenuOnly(role);
    nav('p-dashboard');
  }
  function toggleDesktopSidebar() {
    const side = $('#sidebar'); if (!side) return;
    const collapsed = side.classList.toggle('collapsed');
    try { localStorage.setItem('erapor_sidebar_collapsed', collapsed ? '1' : '0'); } catch (_) {}
  }
  /** Judul & subjudul per halaman — lebih berguna daripada id huruf kapital. */
  const PAGE_META = {
    'p-dashboard': ['Dashboard', 'Ringkasan kerja dan status hari ini'],
    'p-capaian': ['Input Capaian', 'Deskripsi capaian kompetensi per kelas dan mata pelajaran'],
    'p-nilai': ['Input Nilai', 'Input nilai ulangan harian, STS, dan SAS per mata pelajaran'],
    'p-status': ['Status Nilai', 'Kelengkapan nilai per kelas dan mata pelajaran'],
    'p-absen': ['Absensi & Sikap', 'Ketidakhadiran, catatan wali kelas, dan keputusan akhir tahun'],
    'p-ekstra': ['Ekstrakurikuler', 'Jenis ekstrakurikuler, deskripsi standar, dan nilai siswa'],
    'p-tahfidz': ['Capaian Tahfidz (BTQ)', 'Capaian hafalan & tashih santri untuk deskripsi rapor BTQ'],
    'p-kokurikuler': ['Kokurikuler', 'Program kokurikuler & 8 Dimensi Profil Lulusan'],
    'p-rapor': ['Rapor', 'Pratinjau dan cetak rapor periode aktif maupun arsip'],
    'p-induk': ['Buku Induk & Transkrip', 'Rekam akademik lintas semester, grafik perkembangan, dan transkrip'],
    'p-monitor': ['Pantau Kelengkapan', 'Leger nilai, progres capaian, dan pemeriksaan kaidah'],
    'p-siswa': ['Data Siswa', 'Kelola data siswa, promosi kelas, dan kelulusan'],
    'p-akun': ['Akun & Reset', 'Kelola akun multi-peran, penggabungan duplikat, dan reset password'],
    'p-plotting': ['Penugasan & Master', 'Penugasan guru, mata pelajaran & KKM, serta ekstrakurikuler'],
    'p-pengaturan': ['Sekolah & Periode', 'Semester aktif, mode pemeliharaan, identitas sekolah, & bobot nilai'],
    'p-pass': ['Pengaturan Akun', 'Ganti password Anda']
  };

  async function nav(id) {
    const seq = ++navSeq;
    // Tahap 12: id di luar menu role tidak dibuka (Uji memanggil nav('p-rapor')
    // dari konsol — data server tetap ditolak, tapi panel kosong menyesatkan).
    // Fallback ke dashboard; 'p-pass' selalu diizinkan (pintu profil, tak ada
    // di MENUS mana pun).
    const allowed = getAllowedMenuItems(USER).map(m => m[0]);
    if (allowed.indexOf(id) < 0 && id !== 'p-pass') id = 'p-dashboard';
    if (gradeDirty && id !== 'p-nilai') {
      const ok = await confirmBar('Ada perubahan nilai yang belum disimpan. Tinggalkan halaman?');
      if (!ok || seq !== navSeq) return;
      gradeDirty = false;
      updateDirtyIndicator();
    }
    // Draft form lain (Capaian, Absensi, Ekstra, Kokurikuler, Data Siswa) juga
    // harus dikonfirmasi — sebelumnya pindah halaman membuang isian diam-diam.
    for (const name of Object.keys(DRAFT_DEFS_)) {
      if (!draftDirty[name]) continue;
      if (!(await draftConfirmLeave(name, 'Tinggalkan halaman ini?'))) { if (seq === navSeq) return; }
      if (seq !== navSeq) return;
    }
    const wasOnNilai = !$('#p-nilai')?.classList.contains('hidden');
    $$('.page-section').forEach(el => el.classList.add('hidden'));
    const page = document.getElementById(id); if (!page) return;
    page.classList.remove('hidden');
    const meta = PAGE_META[id];
    $('#page-title').textContent = meta ? meta[0] : id.replace('p-', '').replace(/-/g, ' ').toUpperCase();
    const sub = $('#page-sub');
    if (sub) sub.textContent = meta ? meta[1] : 'Sistem Penilaian Terpadu SMP-MA DAFI';
    $$('.nav-item').forEach(el => { el.classList.remove('active-nav'); el.removeAttribute('aria-current'); });
    const activeLink = $('#link-' + id);
    if (activeLink) { activeLink.classList.add('active-nav'); activeLink.setAttribute('aria-current', 'page'); }
    if (innerWidth < 768) closeSidebar();
    if (id === 'p-dashboard') {
      if (USER && isTeacherRole(USER)) loadWorkbench();
      else if (skipNextInitialDashLoad) skipNextInitialDashLoad = false;
      else loadDash();
    }
    if (id === 'p-akun' || id === 'p-plotting') {
      if (id === 'p-akun') switchAkunTab(activeAkunTab, true);
      loadAccounts();
    }
    if (id === 'p-pengaturan') {
      switchSetTab(activeSetTab, true);
      applyPeriods();
      populateSettingsAndWeightForms();
      if (!DATA.settings) refreshInitialData();
    }
    if (id === 'p-siswa') { switchSiswaTab(activeSiswaTab, true); loadSiswaList(); promotionOptions(); }
    if (id === 'p-nilai') {
      const fromWorkbench = pendingWorkbenchMode && pendingWorkbenchMode.page === 'p-nilai';
      const wbMode = fromWorkbench ? pendingWorkbenchMode.mode : null;
      const wbKelas = fromWorkbench ? pendingWorkbenchMode.kelas : '';
      const wbKode = fromWorkbench ? pendingWorkbenchMode.kode : '';
      if (fromWorkbench) pendingWorkbenchMode = null;
      syncPhaseMenus();
      if (wbMode === 'sts' || wbMode === 'sas') {
        activeNilaiMode = wbMode;
        $('#nilai-doc-sts')?.classList.toggle('hidden', wbMode !== 'sts');
        $('#nilai-doc-sas')?.classList.toggle('hidden', wbMode !== 'sas');
        if (fromWorkbench) {
          const nk = $('#n-kelas'), nm = $('#n-mapel');
          const cls = wbKelas || (nk ? nk.value : '');
          if (nk && cls) { nk.value = cls; selectRemember(nk); }
          if (cls) updateSubjects(cls, 'n-mapel');
          if (nm && wbKode) { nm.value = wbKode; selectRemember(nm); }
        }
      }
      applyPageReadOnlyUi('p-nilai');
      if (!fromWorkbench && !(wasOnNilai && gradeDirty)) preselectNilai();
      switchNilaiDocTab(activeNilaiMode, true);
      if (!(wasOnNilai && gradeDirty)) checkAndLoadNilai();
    }
    if (id === 'p-absen') { applyPageReadOnlyUi('p-absen'); switchAbsenTab(activeAbsenTab); }
    if (id === 'p-ekstra') { applyPageReadOnlyUi('p-ekstra'); loadEkstra(); }
    if (id === 'p-tahfidz') { applyPageReadOnlyUi('p-tahfidz'); loadTahfidz(); }
    if (id === 'p-kokurikuler') {
      applyPageReadOnlyUi('p-kokurikuler');
      $('#k-act-form')?.classList.toggle('hidden', KOK_FORM_HIDDEN);
      $('#kok-tab-narasi')?.classList.toggle('hidden', KOK_NARASI_TAB_HIDDEN);
      const kokPrefId = pendingKokActId;
      pendingKokActId = '';
      switchKokTab(activeKokTab, true);
      loadKokurikuler(kokPrefId);
    }
    if (id === 'p-capaian') {
      const fromWbCap = !!(pendingWorkbenchCapaian && pendingWorkbenchCapaian.kelas && pendingWorkbenchCapaian.kode);
      const wbCapMode = (pendingWorkbenchMode && pendingWorkbenchMode.page === 'p-capaian') ? pendingWorkbenchMode.mode : null;
      if (pendingWorkbenchMode && pendingWorkbenchMode.page === 'p-capaian') pendingWorkbenchMode = null;
      syncPhaseMenus();
      if (wbCapMode === 'sts' || wbCapMode === 'sas') {
        activeCapaianTab = wbCapMode;
        $('#cap-tab-sts')?.classList.toggle('hidden', wbCapMode !== 'sts');
        $('#cap-tab-sas')?.classList.toggle('hidden', wbCapMode !== 'sas');
        if (fromWbCap) {
          const ck = $('#c-kelas'), cm = $('#c-mapel');
          const cls = pendingWorkbenchCapaian.kelas || (ck ? ck.value : '');
          if (ck && cls) { ck.value = cls; selectRemember(ck); }
          if (cls) updateSubjects(cls, 'c-mapel');
          if (cm && pendingWorkbenchCapaian.kode) { cm.value = pendingWorkbenchCapaian.kode; selectRemember(cm); }
        }
      }
      applyPageReadOnlyUi('p-capaian');
      if (!fromWbCap) preselectCapaian();
      switchCapaianTab(activeCapaianTab, true);
      loadCapaian({ keepForm: pendingWorkbenchCapaian });
      pendingWorkbenchCapaian = null;
    }
    if (id === 'p-status') {
      if ($('#s-sem')?.value && $('#s-thn')?.value) loadStatus();
    }
    if (id === 'p-rapor') {
      switchRaporTab(activeRaporTab, true);
    }
    if (id === 'p-induk') initIndukPage();
    if (id === 'p-monitor') {
      switchMonTab(activeMonTab, true);
      loadCapaianTracking();
      if ($('#m-kelas')?.value && $('#m-sem')?.value && $('#m-thn')?.value) loadMonitoring();
    }
  }
  function switchKokTab(tab, silent) {
    activeKokTab = (tab === 'nilai' || (tab === 'rekap' && isKokWaka()) || (tab === 'narasi' && !KOK_NARASI_TAB_HIDDEN && isKokWaka())) ? tab : 'kegiatan';
    const isNilai = activeKokTab === 'nilai';
    const isRekap = activeKokTab === 'rekap' && isKokWaka();
    const isNarasi = activeKokTab === 'narasi' && !KOK_NARASI_TAB_HIDDEN && isKokWaka();
    $('#view-kok-kegiatan')?.classList.toggle('hidden', isNilai || isRekap || isNarasi);
    $('#view-kok-nilai')?.classList.toggle('hidden', !isNilai);
    $('#view-kok-rekap')?.classList.toggle('hidden', !isRekap);
    $('#view-kok-narasi')?.classList.toggle('hidden', !isNarasi);
    $('#kok-tab-kegiatan')?.setAttribute('aria-selected', String(activeKokTab === 'kegiatan'));
    $('#kok-tab-nilai')?.setAttribute('aria-selected', String(isNilai));
    $('#kok-tab-rekap')?.classList.toggle('hidden', !isKokWaka());
    $('#kok-tab-rekap')?.setAttribute('aria-selected', String(isRekap));
    $('#kok-tab-narasi')?.classList.toggle('hidden', KOK_NARASI_TAB_HIDDEN);
    $('#kok-tab-narasi')?.setAttribute('aria-selected', String(isNarasi));
    scheduleTabSync();
    if (!silent && isNilai) {
      if (!draftDirty.kokurikuler || !$('#k-table tr[data-nis]')) {
        renderKokurikulerScoreTable();
      }
      applyReadOnlyContainer('#k-table', 'p-kokurikuler');
    }
    if (!silent && isRekap) renderKokurikulerRekapTable();
    if (!silent && isNarasi) renderKokurikulerNarasiForm();
  }
  function switchMonTab(tab, silent) {
    activeMonTab = (tab === 'avg' || tab === 'capaian' || tab === 'kaidah') ? tab : 'leger';
    $('#view-mon-leger')?.classList.toggle('hidden', activeMonTab !== 'leger');
    $('#view-mon-avg')?.classList.toggle('hidden', activeMonTab !== 'avg');
    $('#view-mon-capaian')?.classList.toggle('hidden', activeMonTab !== 'capaian');
    $('#view-mon-kaidah')?.classList.toggle('hidden', activeMonTab !== 'kaidah');
    $('#mon-tab-leger')?.setAttribute('aria-selected', String(activeMonTab === 'leger'));
    $('#mon-tab-avg')?.setAttribute('aria-selected', String(activeMonTab === 'avg'));
    $('#mon-tab-capaian')?.setAttribute('aria-selected', String(activeMonTab === 'capaian'));
    $('#mon-tab-kaidah')?.setAttribute('aria-selected', String(activeMonTab === 'kaidah'));
    scheduleTabSync();
    if (!silent && activeMonTab === 'avg' && !CURRENT_CLASS_AVG_DATA && $('#ma-sem')?.value && $('#ma-thn')?.value) {
      loadClassAverages();
    }
  }
  async function switchSiswaTab(tab, silent) {
    const validTabs = PORTAL_MENU_HIDDEN ? ['form', 'promo'] : ['form', 'promo', 'portal'];
    const nextTab = validTabs.indexOf(tab) >= 0 ? tab : 'list';
    if (!silent && nextTab !== activeSiswaTab && activeSiswaTab === 'form' && draftDirty.siswa) {
      if (!(await draftConfirmLeave('siswa', 'Pindah tab sebelum menyimpan data siswa?'))) return;
    }
    activeSiswaTab = nextTab;
    $('#view-siswa-list')?.classList.toggle('hidden', activeSiswaTab !== 'list');
    $('#view-siswa-form')?.classList.toggle('hidden', activeSiswaTab !== 'form');
    $('#view-siswa-promo')?.classList.toggle('hidden', activeSiswaTab !== 'promo');
    $('#view-siswa-portal')?.classList.toggle('hidden', PORTAL_MENU_HIDDEN || activeSiswaTab !== 'portal');
    $('#siswa-tab-list')?.setAttribute('aria-selected', String(activeSiswaTab === 'list'));
    $('#siswa-tab-form')?.setAttribute('aria-selected', String(activeSiswaTab === 'form'));
    $('#siswa-tab-promo')?.setAttribute('aria-selected', String(activeSiswaTab === 'promo'));
    $('#siswa-tab-portal')?.classList.toggle('hidden', PORTAL_MENU_HIDDEN);
    $('#siswa-tab-portal')?.setAttribute('aria-selected', String(!PORTAL_MENU_HIDDEN && activeSiswaTab === 'portal'));
    scheduleTabSync();
    if (!silent && activeSiswaTab === 'form' && $('#w-nis')?.readOnly) {
      resetSiswaForm();
    } else if (activeSiswaTab === 'form' && !draftBaseline_.siswa) {
      draftSetBaseline('siswa');
    }
    if (!silent && activeSiswaTab === 'portal' && $('#prtl-adm-body') && $('#prtl-adm-body').dataset.loaded !== '1') {
      loadAdminPortalLinks();
    }
  }
  function switchAkunTab(tab, silent) {
    activeAkunTab = ['edit', 'reset', 'audit'].indexOf(tab) >= 0 ? tab : 'list';
    $('#view-akun-list')?.classList.toggle('hidden', activeAkunTab !== 'list');
    $('#view-akun-edit')?.classList.toggle('hidden', activeAkunTab !== 'edit');
    $('#view-akun-reset')?.classList.toggle('hidden', activeAkunTab !== 'reset');
    $('#view-akun-audit')?.classList.toggle('hidden', activeAkunTab !== 'audit');
    $('#akun-tab-list')?.setAttribute('aria-selected', String(activeAkunTab === 'list'));
    $('#akun-tab-edit')?.setAttribute('aria-selected', String(activeAkunTab === 'edit'));
    $('#akun-tab-reset')?.setAttribute('aria-selected', String(activeAkunTab === 'reset'));
    $('#akun-tab-audit')?.setAttribute('aria-selected', String(activeAkunTab === 'audit'));
    scheduleTabSync();
    if (!silent && activeAkunTab === 'audit') {
      loadSystemReadiness();
      if (!$('#audit-table-body')?.children.length) loadAuditLogs();
    }
  }
  function switchSetTab(tab, silent) {
    activeSetTab = ['sekolah', 'bobot'].indexOf(tab) >= 0 ? tab : 'periode';
    $('#view-set-periode')?.classList.toggle('hidden', activeSetTab !== 'periode');
    $('#view-set-sekolah')?.classList.toggle('hidden', activeSetTab !== 'sekolah');
    $('#view-set-bobot')?.classList.toggle('hidden', activeSetTab !== 'bobot');
    $('#set-tab-periode')?.setAttribute('aria-selected', String(activeSetTab === 'periode'));
    $('#set-tab-sekolah')?.setAttribute('aria-selected', String(activeSetTab === 'sekolah'));
    $('#set-tab-bobot')?.setAttribute('aria-selected', String(activeSetTab === 'bobot'));
    scheduleTabSync();
  }
  /** Preselect kelas & mapel pertama agar auto-load benar-benar memuat tabel. */
  // ============================================ Ingat filter kelas & mapel
  // Guru mengampu rata-rata 9 pasangan kelas×mapel (sebagian sampai 18). Tanpa
  // ingatan, setiap login berarti memilih ulang pasangan yang sama dari nol.
  // Disimpan per PERAN di localStorage (bukan per akun) supaya berpindah peran
  // tidak mencampur pilihan. Hanya preferensi tampilan — bukan data siswa —
  // jadi aman ditinggal di komputer bersama.
  const FILTER_MEMO_PREFIX_ = 'erapor_lastfilter.';
  function filterMemoKey_() {
    const role = (USER && USER.role) || 'guest';
    return FILTER_MEMO_PREFIX_ + role;
  }
  function filterMemoRead_() {
    try {
      const raw = localStorage.getItem(filterMemoKey_());
      const obj = raw ? JSON.parse(raw) : null;
      return (obj && typeof obj === 'object') ? obj : {};
    } catch (_) { return {}; }
  }
  function filterMemoWrite_(patch) {
    try {
      const cur = filterMemoRead_();
      localStorage.setItem(filterMemoKey_(), JSON.stringify(Object.assign(cur, patch || {})));
    } catch (_) {}
  }
  /** Apakah sebuah select benar-benar punya opsi bernilai `val`. */
  function selectHas_(id, val) {
    const el = $('#' + id);
    if (!el || !val) return false;
    return Array.from(el.options || []).some(o => o.value === String(val));
  }
  /** Simpan pilihan kelas+mapel halaman tertentu (dipanggil dari handler change). */
  function filterMemoSaveFrom(prefix) {
    const k = $('#' + prefix + '-kelas')?.value || '';
    const m = $('#' + prefix + '-mapel')?.value || '';
    if (!k && !m) return;
    filterMemoWrite_({ [prefix + 'Kelas']: k, [prefix + 'Mapel']: m });
  }


  /**
   * Pulihkan kelas+mapel terakhir untuk prefix ('n' = Nilai, 'c' = Capaian).
   * @returns {boolean} true bila pilihan dari memori berhasil dipasang
   */
  function filterMemoApply_(prefix) {
    const memo = filterMemoRead_();
    const kelas = memo[prefix + 'Kelas'] || '';
    const mapel = memo[prefix + 'Mapel'] || '';
    if (!kelas || !selectHas_(prefix + '-kelas', kelas)) return false;
    $('#' + prefix + '-kelas').value = kelas;
    updateSubjects(kelas, prefix + '-mapel');
    if (mapel && selectHas_(prefix + '-mapel', mapel)) $('#' + prefix + '-mapel').value = mapel;
    return true;
  }
  function preselectNilai() {
    const k = $('#n-kelas'), m = $('#n-mapel');
    // Ingatan filter lebih berguna daripada memilih opsi pertama tiap login.
    if (filterMemoApply_('n')) return;
    if (k && !k.value && k.options.length > 1) k.value = k.options[1].value;
    if (k && k.value) {
      if (!m || !m.value) {
        updateSubjects(k.value, 'n-mapel');
        if (m && m.options.length > 1) { m.value = m.options[1].value; }
      }
    }
  }
  function preselectCapaian() {
    const k = $('#c-kelas'), m = $('#c-mapel');
    if (filterMemoApply_('c')) return;
    if (k && !k.value && k.options.length > 1) k.value = k.options[1].value;
    if (k && k.value) {
      if (!m || !m.value) {
        updateSubjects(k.value, 'c-mapel');
        if (m && m.options.length > 1) { m.value = m.options[1].value; }
      }
    }
  }
  /** Ganti panel rapor (Periode Aktif | Arsip). Inisialisasi arsip dipanggil di sini. */
  function switchRaporTab(tab, silent) {
    if (tab === 'portal' && !PORTAL_MENU_HIDDEN) activeRaporTab = 'portal';
    else activeRaporTab = (ARCHIVE_HIDDEN || tab !== 'arsip') ? 'aktif' : 'arsip';
    const showAktif = activeRaporTab === 'aktif';
    const showArsip = activeRaporTab === 'arsip' && !ARCHIVE_HIDDEN;
    const showPortal = activeRaporTab === 'portal' && !PORTAL_MENU_HIDDEN;
    $('#p-cetak')?.classList.toggle('hidden', !showAktif);
    $('#p-arsip')?.classList.toggle('hidden', !showArsip);
    $('#p-portal-mgr')?.classList.toggle('hidden', !showPortal);
    $('#rapor-tab-active')?.setAttribute('aria-selected', String(showAktif));
    $('#rapor-tab-archive')?.setAttribute('aria-selected', String(showArsip));
    $('#rapor-tab-portal')?.classList.toggle('hidden', PORTAL_MENU_HIDDEN);
    $('#rapor-tab-portal')?.setAttribute('aria-selected', String(showPortal));
    scheduleTabSync();
    if (showArsip) archiveOptions();   // isi filter arsip + gate blok cetak per role
    else if (showPortal) {
      if ($('#prtl-wali-kelas')) $('#prtl-wali-kelas').textContent = (USER && USER.waliKelasOf) || '-';
      loadWaliPortalLinks();
    } else if (showAktif) {
      // Preselect kelas di popDrops tidak memicu loadSiswa (guard isTrusted),
      // jadi muat daftar siswa cetak di sini agar tab Aktif tidak pernah kosong.
      const kelas = $('#r-kelas');
      if (kelas && kelas.value) loadSiswa(kelas.value);
    }
    if (!silent) $('#page-title')?.focus?.();
  }
  function toggleSidebar() {
    const side = $('#sidebar'), overlay = $('#mobile-overlay'), btn = $('#sidebar-toggle');
    const open = side.classList.contains('-translate-x-full');
    side.classList.toggle('-translate-x-full', !open); overlay.classList.toggle('hidden', !open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) side.querySelector('button[data-nav]')?.focus(); else btn.focus();
  }
  function closeSidebar() {
    $('#sidebar').classList.add('-translate-x-full'); $('#mobile-overlay').classList.add('hidden');
    $('#sidebar-toggle').setAttribute('aria-expanded','false');
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && innerWidth < 768 && !$('#sidebar').classList.contains('-translate-x-full')) closeSidebar(); });

  // ---------------------------------------------------------- Drop-downs/data
  function populateStudentClassSelects(classes) {
    const list = classes || [];
    const wKelas = $('#w-kelas');
    if (wKelas) {
      const prev = wKelas.value;
      setOptions(wKelas, list, 'Semua Kelas');
      if (prev && list.indexOf(prev) >= 0) wKelas.value = prev;
    }
    const wIn = $('#w-kelas-input');
    if (wIn) {
      const prevIn = wIn.value;
      setOptions(wIn, list, '-Pilih Kelas-');
      if (prevIn && list.indexOf(prevIn) >= 0) wIn.value = prevIn;
    }
    const indKelas = $('#induk-kelas');
    if (indKelas) {
      if (USER && USER.role === 'Wali Kelas' && USER.waliKelasOf) {
        setOptions(indKelas, [USER.waliKelasOf]);
        indKelas.value = USER.waliKelasOf;
        indKelas.disabled = true;
      } else {
        const prevInd = indKelas.value;
        setOptions(indKelas, list, 'Semua Kelas');
        indKelas.disabled = false;
        if (prevInd && list.indexOf(prevInd) >= 0) indKelas.value = prevInd;
      }
    }
    if ($('#prtl-wali-kelas')) $('#prtl-wali-kelas').textContent = (USER && USER.waliKelasOf) || '-';
  }
  function popDrops(preserve) {
    let classes = DATA.kelas || [];
    if (USER.role === 'Wali Kelas' && USER.waliKelasOf) classes = [USER.waliKelasOf];
    const mapelSelectByKelas = { 'c-kelas': 'c-mapel', 'n-kelas': 'n-mapel' };
    ['c-kelas','n-kelas','a-kelas','e-kelas','k-kelas','r-kelas','m-kelas','th-kelas'].forEach(id => {
      const el = $('#' + id); if (!el) return;
      let targetClasses = classes;
      if (id === 'th-kelas' && USER.role === 'Guru Mapel') {
        targetClasses = [...new Set((DATA.mapel || []).filter(isBtqMapelEntry).map(m => m.kelas))].sort();
      }
      const prevKelas = preserve ? el.value : '';
      const mapelId = mapelSelectByKelas[id];
      const prevMapel = (preserve && mapelId) ? ($('#' + mapelId)?.value || '') : '';
      setOptions(el, targetClasses);
      if (USER.role === 'Wali Kelas' && USER.waliKelasOf) { el.value = USER.waliKelasOf; el.disabled = true; }
      else {
        el.disabled = false;
        if (prevKelas && targetClasses.indexOf(prevKelas) >= 0) el.value = prevKelas;
      }
      // Preselect kelas pertama (Tahap 10) agar halaman auto-load punya input;
      // dispatch sintetis ditahan guard isTrusted di handler change.
      // Untuk Nilai/Capaian, dahulukan kelas terakhir yang dipakai guru.
      if (!el.value && targetClasses.length) el.value = targetClasses[0];
      if (mapelId && !prevKelas) {
        const memo = filterMemoRead_();
        const mKelas = memo[(id === 'n-kelas' ? 'n' : 'c') + 'Kelas'];
        if (id !== 'n-kelas' && id !== 'c-kelas') { /* hanya dua halaman ini yang punya ingatan */ }
        else if (mKelas && classes.indexOf(mKelas) >= 0) el.value = mKelas;
      }
      if (el.value) el.dispatchEvent(new Event('change', { bubbles: true }));
      else if (mapelId) updateSubjects('', mapelId);
      if (mapelId && prevMapel) {
        const mEl = $('#' + mapelId);
        if (mEl && Array.from(mEl.options || []).some(o => o.value === prevMapel)) {
          mEl.value = prevMapel;
          selectRemember(mEl);
          if (id === 'c-kelas') syncCapaianFormFromCache();
        }
      }
    });
    populateStudentClassSelects(DATA.kelas || []);
  }
  function updateSubjects(k, id) {
    const select = $('#' + id);
    if (!k) return setOptions(select, [], '-Pilih Kelas-');
    const phase = (id === 'c-mapel' && typeof activeCapaianTab === 'string') ? activeCapaianTab
      : (id === 'n-mapel' && typeof activeNilaiMode === 'string') ? activeNilaiMode
      : getActiveAssessmentPhase();
    const rows = (DATA.mapel || []).filter(m => (m.kelas === k || m.kelas === 'ALL') && mapelMatchesPhase(m.tampilRapor, phase));
    const seen = new Set();
    const options = rows.filter(m => { if (seen.has(m.kode)) return false; seen.add(m.kode); return true; }).map(m => [m.kode, m.nama]);
    const prev = select ? select.value : '';
    setOptions(select, options, options.length ? false : '-Tidak ada mapel di fase ini-');
    if (select && prev && options.some(o => o[0] === prev)) select.value = prev;
    else if (select && options.length) select.value = options[0][0];
  }
  async function loadDash() {
    try {
      const s = await api('getDashboardStats');
      renderDashStats(s);
    } catch (e) { toast(e.message, false); }
  }

  // ---------------------------------------------------- Daftar tugas guru (Tahap 10)
  /** Klasifikasi status tugas ala Notion Kanban (Belum Mulai · Dalam Proses · Selesai). */
  function classifyWorkbenchTask(t, needsCapaian) {
    const nilai = (t && t.nilai) || { terisi: 0, total: 0, persen: 0 };
    const persen = Number(nilai.persen || 0);
    const terisi = Number(nilai.terisi || 0);
    const hasSts = t && t.capaianSts !== undefined ? Boolean(t.capaianSts) : Boolean(t && t.capaian);
    const hasSas = Boolean(t && t.capaianSas);
    if (t && ['absen', 'catatan', 'ekstra', 'tahfidz', 'kokurikuler', 'status', 'rapor'].indexOf(t.jenis) >= 0) {
      if (Number(nilai.total || 0) > 0 && persen >= 100) return 'done';
      return terisi === 0 ? 'todo' : 'doing';
    }
    if (t && (t.jenis === 'sts' || t.jenis === 'sas')) {
      if (persen === 100) return 'done';
      return terisi === 0 ? 'todo' : 'doing';
    }
    if (t && t.jenis === 'capaian') {
      if (t.phase === 'sts') return hasSts ? 'done' : 'todo';
      if (t.phase === 'sas') return hasSas ? 'done' : 'todo';
      if (!hasSts && !hasSas) return 'todo';
      return (hasSts && hasSas) ? 'done' : 'doing';
    }
    if (!needsCapaian) {
      if (persen === 100) return 'done';
      return terisi === 0 ? 'todo' : 'doing';
    }
    if (persen === 100 && hasSts && hasSas) return 'done';
    if (terisi === 0 && !hasSts && !hasSas) return 'todo';
    return 'doing';
  }
  function makeWbNoticeEl(notice, sasGate) {
    if (!notice) return;
    if (!sasGate || sasGate.unlocked) { notice.classList.add('hidden'); notice.replaceChildren(); return; }
    notice.classList.remove('hidden');
    notice.replaceChildren();
    const ico = document.createElement('i');
    ico.className = 'fas fa-lock';
    ico.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.textContent = sasGate.configured
      ? 'Tugas Mengisi Nilai SAS belum dibuka — otomatis muncul setelah tanggal pembagian rapor STS (' + (sasGate.stsFormatted || sasGate.stsYmd) + ') dilewati.'
      : 'Tugas Mengisi Nilai SAS belum muncul karena Tanggal Pembagian Rapor STS belum diatur Operator/Admin pada menu Sekolah & Periode.';
    notice.appendChild(ico);
    notice.appendChild(txt);
  }
  function workbenchClassRank(kelas) {
    const s = String(kelas || '').trim().toUpperCase();
    // Urutkan tingkat kelas 7 -> 8 -> 9 (mendukung angka 7/8/9 maupun Romawi VII/VIII/IX).
    const mRom = s.match(/^(?:KELAS\s+)?(VIII|VII|IX)(?:$|[\s\-_.]|[A-Z])/);
    if (mRom) return mRom[1] === 'VII' ? 7 : mRom[1] === 'VIII' ? 8 : 9;
    const mNum = s.match(/^(?:KELAS\s+)?([789])(?:$|[\s\-_.]|[A-Z])/);
    if (mNum) return Number(mNum[1]);
    return 99;
  }
  function compareWorkbenchTasks(a, b) {
    const kindOrder = k => (k === 'capaian' ? 0 : k === 'sts' ? 1 : k === 'sas' ? 2 : 3);
    const ka = kindOrder(a && a.jenis), kb = kindOrder(b && b.jenis);
    if (ka !== kb) return ka - kb;
    const ra = workbenchClassRank(a && a.kelas), rb = workbenchClassRank(b && b.kelas);
    if (ra !== rb) return ra - rb;
    const ca = String((a && a.kelas) || '').trim();
    const cb = String((b && b.kelas) || '').trim();
    const clsCmp = ca.localeCompare(cb, 'id', { numeric: true, sensitivity: 'base' });
    if (clsCmp !== 0) return clsCmp;
    const ma = String((a && (a.nama || a.kode)) || '').trim();
    const mb = String((b && (b.nama || b.kode)) || '').trim();
    const mapelCmp = ma.localeCompare(mb, 'id', { numeric: true, sensitivity: 'base' });
    if (mapelCmp !== 0) return mapelCmp;
    return String((a && a.kode) || '').localeCompare(String((b && b.kode) || ''), 'id', { sensitivity: 'base' });
  }
  function openWaliWorkbenchTask(page, subtab, kegiatanId) {
    if (page === 'p-absen') {
      activeAbsenTab = subtab === 'catatan' ? 'catatan' : 'sia';
    } else if (page === 'p-kokurikuler') {
      activeKokTab = (subtab === 'kegiatan' || subtab === 'narasi') ? subtab : 'nilai';
      pendingKokActId = kegiatanId || '';
    } else if (page === 'p-rapor') {
      activeRaporTab = (subtab === 'portal' && !PORTAL_MENU_HIDDEN) ? 'portal' : (subtab === 'arsip' && !ARCHIVE_HIDDEN ? 'arsip' : 'aktif');
    }
    if (page) nav(page);
  }
  function renderWaliNotionBoard(d, area, bar, notice) {
    const titleEl = $('#dash-workbench-title');
    if (titleEl) titleEl.textContent = 'Daftar Tugas Wali Kelas' + (d.kelas ? ' · ' + d.kelas : '');
    if (notice) { notice.classList.add('hidden'); notice.replaceChildren(); }
    const totalTasks = d.tugas.length;
    const doneTasks = d.tugas.filter(t => classifyWorkbenchTask(t, false) === 'done').length;
    const overallPct = totalTasks ? Math.round((doneTasks * 100) / totalTasks) : 0;
    if (bar) bar.classList.remove('hidden');
    if ($('#wb-overall-text')) $('#wb-overall-text').textContent = doneTasks + ' / ' + totalTasks + ' tugas selesai (' + overallPct + '%)';
    if ($('#wb-overall-fill')) $('#wb-overall-fill').style.width = overallPct + '%';

    const tabsWrap = $('#wb-kind-tabs');
    if (tabsWrap) tabsWrap.classList.add('hidden');
    const searchEl = $('#wb-search');
    if (searchEl) searchEl.placeholder = 'Cari tugas wali kelas…';
    const q = (searchEl?.value || '').trim().toLowerCase();

    const filtered = d.tugas.filter(t => {
      if (!q) return true;
      return String(t.nama || '').toLowerCase().includes(q)
        || String(t.tag || '').toLowerCase().includes(q)
        || String(t.deskripsi || '').toLowerCase().includes(q);
    });

    area.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'wb-empty';
      empty.textContent = q ? 'Tidak ada tugas untuk "' + q + '".' : 'Belum ada tugas wali kelas.';
      area.appendChild(empty);
      return;
    }

    const iconMap = {
      absen: 'fa-user-clock',
      catatan: 'fa-comment-dots',
      ekstra: 'fa-running',
      tahfidz: 'fa-quran',
      kokurikuler: 'fa-compass',
      status: 'fa-chart-line',
      rapor: 'fa-print'
    };
    const grid = document.createElement('div');
    grid.className = 'notion-grid';
    filtered.forEach(t => {
      const bucket = classifyWorkbenchTask(t, false);
      const nilai = t.nilai || { terisi: 0, total: 0, persen: 0 };
      const persen = Number(nilai.persen || 0);

      const card = document.createElement('article');
      card.className = 'notion-card' + (bucket === 'done' ? ' notion-card--done' : '');

      const top = document.createElement('div');
      top.className = 'notion-card-top';
      const tags = document.createElement('div');
      tags.className = 'notion-meta-tags';
      const tag = document.createElement('span');
      tag.className = 'notion-tag ' + (t.jenis === 'ekstra' ? 'notion-tag--sts' : t.jenis === 'tahfidz' || t.jenis === 'kokurikuler' ? 'notion-tag--capaian' : t.jenis === 'rapor' ? 'notion-tag--sas' : '');
      tag.textContent = t.tag || 'Tugas';
      tags.appendChild(tag);

      const statusBadge = document.createElement('span');
      statusBadge.className = 'badge ' + (bucket === 'done' ? 'badge-ok' : bucket === 'doing' ? 'badge-warn' : 'badge-neutral');
      statusBadge.textContent = bucket === 'done' ? 'Selesai' : bucket === 'doing' ? 'Dalam Proses' : 'Belum Mulai';
      top.append(tags, statusBadge);
      card.appendChild(top);

      const title = document.createElement('h5');
      title.className = 'notion-card-title';
      title.textContent = t.nama || '-';
      card.appendChild(title);

      if (t.deskripsi) {
        const desc = document.createElement('p');
        desc.className = 'notion-card-desc';
        desc.textContent = t.deskripsi;
        card.appendChild(desc);
      }

      const progRow = document.createElement('div');
      progRow.className = 'notion-progress-row';
      const meter = document.createElement('div');
      meter.className = 'wb-meter';
      meter.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('div');
      fill.className = 'wb-meter-fill';
      fill.style.width = persen + '%';
      if (bucket === 'done') fill.style.background = 'var(--mint)';
      meter.appendChild(fill);
      const stat = document.createElement('span');
      stat.className = 'mono font-semibold';
      stat.textContent = (nilai.terisi ?? 0) + '/' + (nilai.total ?? 0) + ' ' + (t.unit || 'siswa') + ' · ' + persen + '%';
      progRow.append(meter, stat);
      card.appendChild(progRow);

      const actions = document.createElement('div');
      actions.className = 'notion-actions';
      if (t.page) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'notion-btn notion-btn--primary';
        const ico = document.createElement('i');
        ico.className = 'fas ' + (iconMap[t.jenis] || 'fa-arrow-right');
        ico.setAttribute('aria-hidden', 'true');
        btn.append(ico, document.createTextNode(t.actionLabel || 'Buka Menu'));
        btn.onclick = () => openWaliWorkbenchTask(t.page, t.subtab || '', t.kegiatanId || '');
        actions.appendChild(btn);
      }
      if (t.secondaryPage) {
        const secBtn = document.createElement('button');
        secBtn.type = 'button';
        secBtn.className = 'notion-btn';
        secBtn.textContent = t.secondaryLabel || 'Cetak';
        secBtn.onclick = () => openWaliWorkbenchTask(t.secondaryPage, t.secondarySubtab || '', '');
        actions.appendChild(secBtn);
      }
      card.appendChild(actions);
      grid.appendChild(card);
    });
    area.appendChild(grid);
  }
  function renderWorkbenchBoard() {
    const area = $('#dash-workbench-list');
    const bar = $('#wb-toolbar');
    const notice = $('#wb-sas-notice');
    const d = WORKBENCH_CACHE;
    if (!area || !d || !Array.isArray(d.tugas) || !d.tugas.length) return;
    const role = (USER && USER.role) || '';
    const isWaliBoard = d.roleScope === 'wali' || (role === 'Wali Kelas' && d.tugas.some(t => ['absen', 'catatan', 'ekstra', 'tahfidz', 'kokurikuler', 'status', 'rapor'].indexOf(t.jenis) >= 0));
    if (isWaliBoard) {
      renderWaliNotionBoard(d, area, bar, notice);
      return;
    }
    const titleEl = $('#dash-workbench-title');
    if (titleEl) titleEl.textContent = 'Tugas Saya';
    const searchEl = $('#wb-search');
    if (searchEl) searchEl.placeholder = 'Cari mapel atau kelas…';
    const menuIds = (MENUS[role] || []).map(x => x[0]);
    const needsCapaian = menuIds.indexOf('p-capaian') >= 0;
    const hasKindTasks = d.tugas.some(t => !!t.jenis);
    const sasUnlocked = d.sasGate ? Boolean(d.sasGate.unlocked) : d.tugas.some(t => t.jenis === 'sas');
    if (WORKBENCH_KIND === 'sas' && !sasUnlocked) WORKBENCH_KIND = 'all';
    if (WORKBENCH_KIND === 'capaian' && !needsCapaian) WORKBENCH_KIND = 'all';

    makeWbNoticeEl(notice, d.sasGate);

    const totalTasks = d.tugas.length;
    const doneTasks = d.tugas.filter(t => classifyWorkbenchTask(t, needsCapaian) === 'done').length;
    const overallPct = totalTasks ? Math.round((doneTasks * 100) / totalTasks) : 0;
    if (bar) bar.classList.remove('hidden');
    if ($('#wb-overall-text')) $('#wb-overall-text').textContent = doneTasks + ' / ' + totalTasks + ' tugas selesai (' + overallPct + '%)';
    if ($('#wb-overall-fill')) $('#wb-overall-fill').style.width = overallPct + '%';

    const tabsWrap = $('#wb-kind-tabs');
    if (tabsWrap) {
      tabsWrap.classList.toggle('hidden', !hasKindTasks);
      const counts = {
        all: totalTasks,
        sts: d.tugas.filter(t => t.jenis === 'sts').length,
        sas: d.tugas.filter(t => t.jenis === 'sas').length,
        capaian: d.tugas.filter(t => t.jenis === 'capaian').length
      };
      if (WORKBENCH_KIND === 'sts' && counts.sts === 0) WORKBENCH_KIND = 'all';
      const labels = { all: 'Semua', sts: 'Nilai STS', sas: 'Nilai SAS', capaian: 'Capaian' };
      $$('#wb-kind-tabs .wb-kind-btn').forEach(btn => {
        const k = btn.dataset.wbKind || 'all';
        const show = k === 'all' || (k === 'sts' && counts.sts > 0) || (k === 'sas' && sasUnlocked) || (k === 'capaian' && needsCapaian);
        btn.classList.toggle('hidden', !show);
        btn.classList.toggle('active', k === WORKBENCH_KIND);
        btn.textContent = (labels[k] || k) + ' (' + (counts[k] ?? 0) + ')';
      });
    }

    const q = ($('#wb-search')?.value || '').trim().toLowerCase();
    const filtered = d.tugas.filter(t => {
      if (hasKindTasks && WORKBENCH_KIND !== 'all' && t.jenis !== WORKBENCH_KIND) return false;
      if (!q) return true;
      return String(t.nama || '').toLowerCase().includes(q) ||
        String(t.kode || '').toLowerCase().includes(q) ||
        String(t.kelas || '').toLowerCase().includes(q) ||
        String(t.label || '').toLowerCase().includes(q);
    }).sort(compareWorkbenchTasks);

    const pendingItems = [];
    const doneItems = [];
    filtered.forEach(t => {
      const bucket = classifyWorkbenchTask(t, needsCapaian);
      if (bucket === 'done') doneItems.push({ task: t, bucket });
      else pendingItems.push({ task: t, bucket });
    });

    const buildTaskRow = (item) => {
      const t = item.task;
      const bucket = item.bucket;
      const kind = t.jenis || 'legacy';
      const nilai = t.nilai || { terisi: 0, total: 0, persen: 0 };
      const persen = Number(nilai.persen || 0);
      const hasSts = t.capaianSts !== undefined ? Boolean(t.capaianSts) : Boolean(t.capaian);
      const hasSas = Boolean(t.capaianSas);

      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'wb-row' + (bucket === 'done' ? ' wb-row--done' : '');

      const main = document.createElement('div');
      main.className = 'wb-row-main';

      const dot = document.createElement('span');
      dot.className = 'wb-dot wb-dot--' + bucket;
      dot.setAttribute('aria-hidden', 'true');
      main.appendChild(dot);

      if (kind !== 'legacy') {
        const tag = document.createElement('span');
        tag.className = 'notion-tag notion-tag--' + kind;
        tag.textContent = kind === 'sts' ? 'Nilai STS' : kind === 'sas' ? 'Nilai SAS' : 'Capaian';
        main.appendChild(tag);
      }

      const title = document.createElement('span');
      title.className = 'wb-row-title';
      title.textContent = t.nama || t.kode || '-';
      const sep = document.createElement('span');
      sep.className = 'wb-row-sep';
      sep.textContent = '·';
      sep.setAttribute('aria-hidden', 'true');
      const kelasEl = document.createElement('span');
      kelasEl.className = 'wb-row-kelas';
      kelasEl.textContent = t.kelas || '-';
      main.append(title, sep, kelasEl);

      const meta = document.createElement('div');
      meta.className = 'wb-row-meta';
      const stat = document.createElement('span');
      stat.className = 'wb-row-stat mono' + (bucket === 'done' ? ' wb-row-stat--done' : '');
      if (kind === 'capaian') {
        const totCap = Number(nilai.total ?? 2);
        stat.textContent = totCap <= 1
          ? (persen === 100 ? 'Sudah diisi' : 'Belum diisi')
          : ((nilai.terisi ?? 0) + '/' + totCap);
      } else {
        stat.textContent = (nilai.terisi ?? 0) + '/' + (nilai.total ?? 0) + ' siswa';
      }
      meta.appendChild(stat);

      let clickHandler = null;
      if (kind === 'capaian') {
        if (needsCapaian) {
          const targetTab = t.phase === 'sas' ? 'sas' : 'sts';
          clickHandler = () => openWorkbench('p-capaian', t.kelas, t.kode, targetTab);
        } else if (menuIds.indexOf('p-status') >= 0) {
          clickHandler = () => nav('p-status');
        }
      } else if (kind === 'sts' || kind === 'sas') {
        if (menuIds.indexOf('p-nilai') >= 0) {
          clickHandler = () => openWorkbench('p-nilai', t.kelas, t.kode, kind);
        } else if (menuIds.indexOf('p-status') >= 0) {
          clickHandler = () => nav('p-status');
        }
      } else {
        if (menuIds.indexOf('p-nilai') >= 0) {
          clickHandler = () => openWorkbench('p-nilai', t.kelas, t.kode, 'sts');
        } else if (needsCapaian) {
          clickHandler = () => openWorkbench('p-capaian', t.kelas, t.kode, hasSts && !hasSas ? 'sas' : 'sts');
        } else if (menuIds.indexOf('p-status') >= 0) {
          clickHandler = () => nav('p-status');
        }
      }

      if (clickHandler) {
        row.onclick = clickHandler;
        const arrow = document.createElement('i');
        arrow.className = 'fas fa-chevron-right wb-row-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        meta.appendChild(arrow);
      } else {
        row.disabled = true;
      }

      row.append(main, meta);
      return row;
    };

    area.replaceChildren();
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'wb-empty';
      empty.textContent = q ? 'Tidak ada tugas untuk "' + q + '".' : 'Tidak ada tugas pada filter ini.';
      area.appendChild(empty);
      return;
    }

    if (pendingItems.length) {
      const pendingList = document.createElement('div');
      pendingList.className = 'wb-list';
      pendingItems.forEach(item => pendingList.appendChild(buildTaskRow(item)));
      area.appendChild(pendingList);
    } else if (doneItems.length) {
      const allDone = document.createElement('div');
      allDone.className = 'wb-all-done';
      const ico = document.createElement('i');
      ico.className = 'fas fa-check-circle';
      ico.setAttribute('aria-hidden', 'true');
      allDone.append(ico, 'Semua tugas pada filter ini sudah selesai.');
      area.appendChild(allDone);
    }

    if (doneItems.length) {
      const doneWrap = document.createElement('div');
      doneWrap.className = 'wb-done-wrap';

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.id = 'wb-done-toggle';
      toggleBtn.className = 'wb-done-toggle';
      toggleBtn.setAttribute('aria-expanded', WORKBENCH_SHOW_DONE ? 'true' : 'false');

      const chev = document.createElement('i');
      chev.className = 'fas fa-chevron-right';
      chev.setAttribute('aria-hidden', 'true');
      const dot = document.createElement('span');
      dot.className = 'wb-dot wb-dot--done';
      dot.setAttribute('aria-hidden', 'true');
      const lbl = document.createElement('span');
      lbl.textContent = (WORKBENCH_SHOW_DONE ? 'Sembunyikan Selesai (' : 'Lihat Selesai (') + doneItems.length + ')';
      toggleBtn.append(chev, dot, lbl);

      const doneList = document.createElement('div');
      doneList.id = 'wb-done-list';
      doneList.className = 'wb-list wb-done-list';
      if (!WORKBENCH_SHOW_DONE) doneList.classList.add('hidden');
      doneItems.forEach(item => doneList.appendChild(buildTaskRow(item)));

      toggleBtn.onclick = () => {
        WORKBENCH_SHOW_DONE = !WORKBENCH_SHOW_DONE;
        doneList.classList.toggle('hidden', !WORKBENCH_SHOW_DONE);
        toggleBtn.setAttribute('aria-expanded', WORKBENCH_SHOW_DONE ? 'true' : 'false');
        lbl.textContent = (WORKBENCH_SHOW_DONE ? 'Sembunyikan Selesai (' : 'Lihat Selesai (') + doneItems.length + ')';
      };

      doneWrap.append(toggleBtn, doneList);
      area.appendChild(doneWrap);
    }
  }

  /** Dashboard Guru Mapel & Wali Kelas: daftar minimalis Nilai STS · Nilai SAS · Capaian + toggle Lihat Selesai. */
  async function loadWorkbench() {
    const area = $('#dash-workbench-list');
    const bar = $('#wb-toolbar');
    const notice = $('#wb-sas-notice');
    if (!area) return;
    const seq = ++workbenchSeq;   // pemanggil bersaing → hanya yang terakhir merender
    const isWali = USER && USER.role === 'Wali Kelas';
    const title = $('#dash-workbench-title');
    if (title) title.textContent = isWali ? 'Daftar Tugas Wali Kelas' : 'Tugas Saya';
    if (!WORKBENCH_CACHE) area.innerHTML = buildSkeletonHtml('rows', 4);
    else area.replaceChildren();
    let d;
    try {
      d = await api('getMyWorkbench', {}, { silent: true });
    } catch (e) {
      if (seq !== workbenchSeq) return;
      WORKBENCH_CACHE = null;
      if (bar) bar.classList.add('hidden');
      if (notice) notice.classList.add('hidden');
      renderWaliAlert(null);
      const err = document.createElement('div'); err.className = 'callout bad';
      err.setAttribute('role', 'alert'); err.textContent = e.message;
      area.appendChild(err); return;
    }
    if (seq !== workbenchSeq) return;   // request lebih baru sudah mengambil alih area
    if (!d.periode) {
      WORKBENCH_CACHE = null;
      if (bar) bar.classList.add('hidden');
      if (notice) notice.classList.add('hidden');
      renderWaliAlert(null);
      const warn = document.createElement('div'); warn.className = 'callout';
      warn.setAttribute('role', 'status');
      warn.textContent = 'Periode aktif belum ditetapkan Operator/Admin — input nilai, absensi, ekstra, dan capaian belum dapat ditulis.';
      area.appendChild(warn); return;
    }
    if (!d.tugas || !d.tugas.length) {
      WORKBENCH_CACHE = null;
      if (bar) bar.classList.add('hidden');
      if (notice) notice.classList.add('hidden');
      renderWaliAlert(d.peringatan);
      const empty = document.createElement('div'); empty.className = 'empty-state';
      empty.textContent = isWali
        ? 'Kelas binaan Wali Kelas belum ditetapkan oleh Operator/Admin.'
        : 'Belum ada penugasan mata pelajaran untuk akun ini.';
      area.appendChild(empty); return;
    }
    WORKBENCH_CACHE = d;
    renderWaliAlert(d.peringatan);
    renderWorkbenchBoard();
  }
  function applyWaliAlertExpandedUi() {
    const head = $('#dash-wali-alert-head'), list = $('#dash-wali-alert-list'), btn = $('#dash-wali-alert-toggle');
    if (list) list.classList.toggle('hidden', !WALI_ALERT_OPEN);
    if (head) {
      head.style.marginBottom = WALI_ALERT_OPEN ? '.9rem' : '0';
      head.style.paddingBottom = WALI_ALERT_OPEN ? '.75rem' : '0';
      head.style.borderBottom = WALI_ALERT_OPEN ? '1px solid var(--border)' : '0';
    }
    if (btn) {
      btn.setAttribute('aria-expanded', String(WALI_ALERT_OPEN));
      btn.innerHTML = '<i class="fas fa-chevron-down mr-1" aria-hidden="true"></i> '
        + (WALI_ALERT_OPEN ? 'Sembunyikan' : 'Lihat Detail');
    }
  }
  function toggleWaliAlert() {
    WALI_ALERT_OPEN = !WALI_ALERT_OPEN;
    applyWaliAlertExpandedUi();
  }
  function renderWaliAlert(peringatan) {
    const card = $('#dash-wali-alert'), list = $('#dash-wali-alert-list');
    if (!card || !list) return;
    list.replaceChildren();
    const diBawah = peringatan && Array.isArray(peringatan.diBawah) ? peringatan.diBawah : [];
    const belumLengkap = peringatan && Array.isArray(peringatan.belumLengkap) ? peringatan.belumLengkap : [];
    if (!peringatan || (!diBawah.length && !belumLengkap.length)) {
      card.classList.add('hidden'); return;
    }
    card.classList.remove('hidden');
    const hint = $('#dash-wali-alert-hint');
    if (hint) {
      const parts = [];
      if (diBawah.length) parts.push(diBawah.length + ' di bawah KKM (' + peringatan.jenisRapor + ')');
      if (belumLengkap.length) parts.push(belumLengkap.length + ' STS belum terisi');
      hint.textContent = parts.join(' · ');
    }
    applyWaliAlertExpandedUi();
    const addGroup = (title, rows, kind) => {
      if (!rows.length) return;
      const group = document.createElement('div');
      group.className = 'mb-4';
      const heading = document.createElement('h5');
      heading.className = 'font-semibold text-sm mb-2';
      heading.textContent = title + ' (' + rows.length + ')';
      group.appendChild(heading);
      const ul = document.createElement('ul');
      ul.className = 'divide-y divide-gray-100';
      rows.forEach(item => {
        const li = document.createElement('li'); li.className = 'status-row';
        const label = document.createElement('span'); label.className = 'name';
        const badge = document.createElement('span'); badge.className = 'badge ' + kind;
        if (kind === 'badge-bad') {
          label.textContent = item.nama + ' · ' + item.mapel + (item.kkm ? ' (KKM ' + item.kkm + ')' : '');
          badge.textContent = String(item.nilai);
        } else {
          label.textContent = item.nama + ' · mapel belum lengkap: ' + (Array.isArray(item.mapel) ? item.mapel.join(', ') : '');
          badge.textContent = 'STS belum terisi';
        }
        li.append(label, badge); ul.appendChild(li);
      });
      group.appendChild(ul); list.appendChild(group);
    };
    addGroup('Nilai di bawah KKM (' + peringatan.jenisRapor + ')', diBawah, 'badge-bad');
    addGroup('Belum lengkap — STS belum terisi', belumLengkap, 'badge-warn');
  }

  /** Pintu langsung dari dashboard: preselect kelas+mapel (+ tab STS/SAS) lalu buka halaman. */
  function openWorkbench(page, kelas, kode, mode) {
    const prefix = page === 'p-nilai' ? 'n' : 'c';
    if (mode === 'sts' || mode === 'sas') {
      pendingWorkbenchMode = { page, mode, kelas, kode };
      if (page === 'p-nilai') activeNilaiMode = mode;
      else activeCapaianTab = mode;
    } else {
      pendingWorkbenchMode = { page, mode: null, kelas, kode };
    }
    const k = $('#' + prefix + '-kelas'), m = $('#' + prefix + '-mapel');
    if (k) { k.value = kelas; updateSubjects(kelas, prefix + '-mapel'); selectRemember(k); }
    if (m) { m.value = kode; selectRemember(m); }
    if (page === 'p-capaian') {
      pendingWorkbenchCapaian = { kelas, kode };
    }
    nav(page);
  }

  // --------------------------------------------------------- Capaian (Tabel + Form Terpisah + Cek Kaidah)
  const CAPAIAN_TYPO_MAP = {
    yg: 'yang', dgn: 'dengan', dg: 'dengan', utk: 'untuk', pd: 'pada', dlm: 'dalam',
    tsb: 'tersebut', krn: 'karena', sdh: 'sudah', blm: 'belum', spt: 'seperti', dr: 'dari',
    kpd: 'kepada', thd: 'terhadap', tdk: 'tidak', bkn: 'bukan', shg: 'sehingga', hrs: 'harus',
    dpt: 'dapat', mjd: 'menjadi', sm: 'sama', jga: 'juga', org: 'orang', bbrp: 'beberapa',
    analisa: 'analisis', menganalisa: 'menganalisis',
    diatas: 'di atas', dibawah: 'di bawah', didalam: 'di dalam', diluar: 'di luar',
    diantara: 'di antara', diantaranya: 'di antaranya', disamping: 'di samping',
    praktek: 'praktik', mempraktekkan: 'mempraktikkan', dipraktekkan: 'dipraktikkan',
    aktifitas: 'aktivitas', kreatifitas: 'kreativitas', efektifitas: 'efektivitas',
    produktifitas: 'produktivitas', objektifitas: 'objektivitas', subjektifitas: 'subjektivitas',
    kwalitas: 'kualitas', kwantitas: 'kuantitas', frekwensi: 'frekuensi', konsekwensi: 'konsekuensi',
    resiko: 'risiko', sistim: 'sistem', tehnik: 'teknik', tekhnologi: 'teknologi',
    metoda: 'metode', jadual: 'jadwal', ijin: 'izin', silahkan: 'silakan',
    hakekat: 'hakikat', kaedah: 'kaidah', konkrit: 'konkret', kongkrit: 'konkret',
    komplit: 'komplet', komplek: 'kompleks', nasehat: 'nasihat', menasehati: 'menasihati',
    karir: 'karier', faham: 'paham', memfahami: 'memahami', mefahami: 'memahami',
    difahami: 'dipahami', fikir: 'pikir', berfikir: 'berpikir', memfikirkan: 'memikirkan',
    terfikir: 'terpikir', obyek: 'objek', subyek: 'subjek', ketrampilan: 'keterampilan',
    hapal: 'hafal', menghapal: 'menghafal', menghapalkan: 'menghafalkan', dihapalkan: 'dihafalkan',
    merubah: 'mengubah', dirubah: 'diubah', merobah: 'mengubah',
    terimakasih: 'terima kasih', standart: 'standar', apotik: 'apotek', atlit: 'atlet',
    diagnosa: 'diagnosis', hirarki: 'hierarki', hipotesa: 'hipotesis', sintesa: 'sintesis',
    kordinasi: 'koordinasi'
  };
  const CAPAIAN_CHAT_2_SET = new Set(['yg', 'dg', 'pd', 'dr', 'sm']);
  const CAPAIAN_UPPER_KEEP_RE = /^(?:(?:Al|As|Ar|An|Ad|At|Az)-[A-Z][A-Za-zÀ-ÖØ-öø-ÿ'-]*|Indonesia|Inggris|Arab|Jawa|Sunda|Madura|Islam|Allah|Nabi|Rasul|Muhammad|Pancasila|Nusantara|ASEAN|Quran|Qur'an|Hadis|Hadits|PKn|PPKn|P5RA)$/;
  const CAPAIAN_PREFIX_RULES = [
    {
      code: 'AWALAN_POIN',
      re: /^(?:[-•*–—]+|\d+[.)])\s+/,
      label: 'Simbol poin/nomor di awal',
      detail: 'Jangan gunakan tanda poin atau nomor (-, •, 1.) di awal deskripsi.'
    },
    {
      code: 'AWALAN_TEMPLATE',
      re: /^(?:menunjukkan\s+(?:penguasaan|pemahaman)\b[^,.]*?\bdalam\s+|menunjukkan\s+(?:penguasaan|pemahaman)\s+)/i,
      label: 'Mengulang frasa pembuka rapor',
      detail: 'Jangan tulis ulang "Menunjukkan penguasaan/pemahaman..." karena sudah ditambahkan otomatis di rapor.'
    },
    {
      code: 'AWALAN_SUBJEK',
      re: /^(?:(?:peserta\s+didik|siswa|murid|ananda)\s+(?:mampu|dapat|telah|sudah|bisa|berhasil)\s+|(?:peserta\s+didik|siswa|murid|ananda)\s+)/i,
      label: 'Awalan subjek "Siswa/Ananda mampu..."',
      detail: 'Hindari kata "Siswa/Peserta didik/Ananda mampu..." karena frasa langsung disambung setelah kata "dalam".'
    },
    {
      code: 'AWALAN_PREPOSISI',
      re: /^(?:dalam|tentang|mengenai)\s+/i,
      label: 'Kata depan ganda (dalam/tentang)',
      detail: 'Hindari kata "dalam / tentang / mengenai" di awal karena muncul tepat setelah "...dalam".'
    }
  ];

  function shouldKeepInitialUpper(word) {
    if (!word) return false;
    if (CAPAIAN_UPPER_KEEP_RE.test(word)) return true;
    return /^[A-Z]{2,5}\d*$/.test(word) || /^[A-Z]\d+$/.test(word);
  }
  function processCapaianWords(str, applyFix) {
    const found = [];
    const out = String(str || '').replace(/[A-Za-zÀ-ÖØ-öø-ÿ]+/g, function(word, offset, full) {
      const prev = offset > 0 ? full[offset - 1] : '';
      const next = offset + word.length < full.length ? full[offset + word.length] : '';
      if (/[0-9_-]/.test(prev) || /[0-9_-]/.test(next)) return word;
      const lower = word.toLowerCase();
      const rep = CAPAIAN_TYPO_MAP[lower];
      if (!rep) return word;
      if (CAPAIAN_CHAT_2_SET.has(lower) && (word === word.toUpperCase() || (lower === 'dr' && next === '.'))) return word;
      if (!found.some(x => x.found.toLowerCase() === lower)) found.push({ found: word, suggest: rep });
      return applyFix ? rep : word;
    });
    return { text: out, typos: found };
  }
  function stripCapaianPrefixes(str) {
    let cur = String(str || '');
    const matched = [];
    for (let step = 0; step < 5; step++) {
      let changed = false;
      for (let i = 0; i < CAPAIAN_PREFIX_RULES.length; i++) {
        const rule = CAPAIAN_PREFIX_RULES[i];
        if (rule.re.test(cur)) {
          cur = cur.replace(rule.re, '');
          if (!matched.some(m => m.code === rule.code)) matched.push(rule);
          changed = true;
          break;
        }
      }
      if (!changed) break;
    }
    return { text: cur, matched: matched };
  }
  function autoFixCapaianKaidah(raw) {
    let s = String(raw || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!s) return '';
    s = stripCapaianPrefixes(s).text.trim();
    s = s.replace(/\s+([.,;:!?])/g, '$1').replace(/([,;])([^\s\d.,;:)"'\-])/g, '$1 $2');
    s = processCapaianWords(s, true).text;
    const hasAllCapsRun = /\b[A-Z]{2,}\s+[A-Z]{2,}\s+[A-Z]{2,}\b/.test(s);
    s = s.replace(hasAllCapsRun ? /\b[A-Z]{2,}\b/g : /\b[A-Z]{7,}\b/g, w => {
      if (CAPAIAN_UPPER_KEEP_RE.test(w)) return w;
      if (!hasAllCapsRun && shouldKeepInitialUpper(w)) return w;
      const tc = w[0] + w.slice(1).toLowerCase();
      return CAPAIAN_UPPER_KEEP_RE.test(tc) ? tc : w.toLowerCase();
    });
    s = s.replace(/\s{2,}/g, ' ').trim();
    if (!s) return '';
    const fwMatch = s.match(/^([("'[\s]*)([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'-]*)/);
    if (fwMatch && /^[A-Z]/.test(fwMatch[2]) && !shouldKeepInitialUpper(fwMatch[2])) {
      const idx = fwMatch[1].length;
      const w = fwMatch[2];
      const repl = w === w.toUpperCase() ? w.toLowerCase() : (w[0].toLowerCase() + w.slice(1));
      s = s.slice(0, idx) + repl + s.slice(idx + w.length);
    }
    s = s.replace(/[\s.,;:?!]+$/g, '').trim();
    return s ? s + '.' : '';
  }
  function analyzeCapaianKaidah(raw, maxWords) {
    const wordLimit = Number(maxWords) > 0 ? Number(maxWords) : 25;
    const str = String(raw === undefined || raw === null ? '' : raw);
    const trimmed = str.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    if (!trimmed) {
      return { empty: true, ok: true, wordCount: 0, issues: [], canAutoFix: false, fixed: '', preview: '' };
    }
    const issues = [];
    if (/[\r\n]/.test(str)) {
      issues.push({ code: 'BARIS_BARU', label: 'Ada baris baru (Enter)', detail: 'Hindari tombol Enter di tengah deskripsi capaian.' });
    }
    if (/^\s|\s$|\s{2,}/.test(str.replace(/[\r\n]+/g, ' '))) {
      issues.push({ code: 'SPASI_BERLEBIH', label: 'Spasi berlebih', detail: 'Terdapat spasi ganda atau spasi di awal/akhir teks.' });
    }
    const flat = str.replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (/\s+[.,;:!?]/.test(flat)) {
      issues.push({ code: 'SPASI_SEBELUM_TANDA_BACA', label: 'Spasi sebelum tanda baca', detail: 'Jangan beri spasi sebelum tanda titik atau koma (contoh salah: "aljabar .").' });
    }
    if (/[,;][^\s\d.,;:)"'\-]/.test(flat)) {
      issues.push({ code: 'SPASI_SETELAH_KOMA', label: 'Kurang spasi setelah koma', detail: 'Beri satu spasi setelah tanda koma atau titik koma (contoh: "aljabar, geometri").' });
    }
    const pref = stripCapaianPrefixes(flat);
    pref.matched.forEach(rule => {
      issues.push({ code: rule.code, label: rule.label, detail: rule.detail });
    });
    const afterPref = pref.text.trim();
    const fwMatch = afterPref.match(/^[("'[\s]*([A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'-]*)/);
    if (fwMatch && /^[A-Z]/.test(fwMatch[1]) && !shouldKeepInitialUpper(fwMatch[1])) {
      issues.push({
        code: 'KAPITAL_AWAL',
        label: 'Huruf pertama kapital',
        detail: 'Awali dengan huruf kecil (bukan "' + fwMatch[1] + '") karena menyambung setelah "...dalam ", kecuali singkatan/nama diri.'
      });
    }
    if (/\b[A-Z]{7,}\b/.test(flat) || /\b[A-Z]{2,}\s+[A-Z]{2,}\s+[A-Z]{2,}\b/.test(flat)) {
      issues.push({ code: 'KAPITAL_BERLEBIH', label: 'Kapital berlebihan (ALL CAPS)', detail: 'Hindari mengetik kata biasa seluruhnya dengan HURUF KAPITAL.' });
    }
    const typoScan = processCapaianWords(flat, false);
    if (typoScan.typos.length) {
      const sample = typoScan.typos.slice(0, 3).map(t => '"' + t.found + '" -> "' + t.suggest + '"').join(', ');
      issues.push({
        code: 'KATA_TIDAK_BAKU',
        label: 'Kata tidak baku/singkatan (' + typoScan.typos.map(t => t.found).slice(0, 3).join(', ') + ')',
        detail: 'Gunakan kata baku sesuai EYD V: ' + sample + (typoScan.typos.length > 3 ? ', dll.' : '.')
      });
    }
    if (/\.{2,}$/.test(flat)) {
      issues.push({ code: 'TITIK_GANDA', label: 'Titik ganda di akhir', detail: 'Gunakan satu tanda titik (.) saja di akhir deskripsi.' });
    } else if (/[,;:?!]$/.test(flat)) {
      issues.push({ code: 'TANDA_BACA_AKHIR_SALAH', label: 'Tanda baca akhir bukan titik', detail: 'Akhiri deskripsi capaian dengan tanda titik (.), bukan koma/tanda tanya/tanda seru.' });
    } else if (!/\.$/.test(flat)) {
      issues.push({ code: 'TANPA_TITIK', label: 'Belum diakhiri tanda titik', detail: 'Akhiri deskripsi capaian dengan tanda titik (.).' });
    }
    if (wordCount > wordLimit) {
      issues.push({ code: 'MELEBIHI_BATAS_KATA', label: 'Melebihi ' + wordLimit + ' kata', detail: 'Deskripsi maksimal ' + wordLimit + ' kata (saat ini ' + wordCount + ' kata).' });
    } else if (wordCount < 3) {
      issues.push({ code: 'TERLALU_SINGKAT', label: 'Terlalu singkat (< 3 kata)', detail: 'Jelaskan kompetensi yang dicapai siswa minimal 3 kata agar informatif.' });
    }
    const fixed = autoFixCapaianKaidah(str);
    const canAutoFix = Boolean(fixed && fixed !== str);
    return {
      empty: false,
      ok: issues.length === 0,
      wordCount: wordCount,
      issues: issues,
      canAutoFix: canAutoFix,
      fixed: fixed,
      preview: 'Menunjukkan penguasaan yang sangat baik dalam ' + flat
    };
  }
  const CAPAIAN_FIELDS = {
    sts: {
      textId: 'c-text', countId: 'c-count', previewId: 'c-preview',
      boxId: 'c-kaidah-box', titleId: 'c-kaidah-title', listId: 'c-kaidah-list',
      fixBtnId: 'btn-c-autofix', label: 'STS', maxWords: 25
    },
    sas: {
      textId: 'c-sas-text', countId: 'c-sas-count', previewId: 'c-sas-preview',
      boxId: 'c-sas-kaidah-box', titleId: 'c-sas-kaidah-title', listId: 'c-sas-kaidah-list',
      fixBtnId: 'btn-c-sas-autofix', label: 'SAS', maxWords: 30
    }
  };
  let capaianFormLoadedKey = '';
  let pendingWorkbenchCapaian = null;
  function updateCapaianBtqHint() {
    const kode = $('#c-mapel')?.value || '';
    const isBtq = isBtqKode(kode);
    $('#c-btq-hint')?.classList.toggle('hidden', !isBtq);
  }
  function syncCapaianFormFromCache(forceFromUser) {
    updateCapaianBtqHint();
    const kelas = $('#c-kelas')?.value || '', kode = $('#c-mapel')?.value || '';
    const key = kelas && kode ? kelas + '|' + kode : '';
    const item = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    const refBox = $('#c-sas-ref-box'), refTxt = $('#c-sas-ref-text');
    if (refBox && refTxt) {
      const hasSts = Boolean(item && item.capaian && String(item.capaian).trim());
      refBox.classList.toggle('hidden', !hasSts);
      refTxt.textContent = hasSts ? item.capaian : '';
    }
    if (!forceFromUser && !capaianFormLoadedKey) return;
    if (key && (forceFromUser || capaianFormLoadedKey !== key)) {
      capaianFormLoadedKey = key;
      if ($('#c-text')) $('#c-text').value = item ? (item.capaian || '') : '';
      if ($('#c-sas-text')) $('#c-sas-text').value = item ? (item.capaianSas || '') : '';
      if ($('#c-form-title')) {
        const modeLbl = activeCapaianTab === 'sas' ? 'SAS' : 'STS';
        const hasAny = item && (item.capaian || item.capaianSas);
        $('#c-form-title').textContent = (hasAny ? 'Ubah Capaian ' : 'Isi Capaian ') + modeLbl + ': ' + kelas + ' — ' + (item ? item.nama : kode);
      }
      updateCapaianCount();
    }
  }
  function switchCapaianTab(tab, silent) {
    const requested = tab === 'sas' ? 'sas' : 'sts';
    if (!silent && requested !== getActiveAssessmentPhase()) return;
    activeCapaianTab = requested;
    const isSas = activeCapaianTab === 'sas';
    $('#cap-tab-sts')?.setAttribute('aria-selected', String(!isSas));
    $('#cap-tab-sas')?.setAttribute('aria-selected', String(isSas));
    scheduleTabSync();
    $('#c-sts-pane')?.classList.toggle('hidden', isSas);
    $('#c-sas-pane')?.classList.toggle('hidden', !isSas);
    const colHead = $('#c-col-head');
    if (colHead) colHead.textContent = isSas ? 'Deskripsi SAS' : 'Deskripsi STS';
    const hint = $('#c-form-hint');
    if (hint) {
      hint.textContent = isSas
        ? 'Isi ringkasan materi Akhir Semester (maksimal 30 kata); biarkan kosong bila masih sama dengan STS.'
        : 'Isi ringkasan materi Tengah Semester (maksimal 25 kata) yang disambung setelah kata "dalam".';
    }
    const kelas = $('#c-kelas')?.value || '', kode = $('#c-mapel')?.value || '';
    const item = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    const titleEl = $('#c-form-title');
    if (titleEl) {
      const modeLbl = isSas ? 'SAS' : 'STS';
      titleEl.textContent = (capaianFormLoadedKey && item)
        ? ('Ubah Capaian ' + modeLbl + ': ' + kelas + ' — ' + item.nama)
        : ('Tambah / Ubah Deskripsi Capaian (' + modeLbl + ')');
    }
    const refBox = $('#c-sas-ref-box'), refTxt = $('#c-sas-ref-text');
    if (refBox && refTxt) {
      const stsForRef = ($('#c-text')?.value || (item && item.capaian) || '').trim();
      refBox.classList.toggle('hidden', !stsForRef);
      refTxt.textContent = stsForRef;
    }
    updateCapaianBtqHint();
    updateCapaianCount(activeCapaianTab);
    if (!silent) renderCapaianTable();
  }
  function resetCapaianForm() {
    capaianFormLoadedKey = '';
    if ($('#c-text')) $('#c-text').value = '';
    if ($('#c-sas-text')) $('#c-sas-text').value = '';
    const modeLbl = activeCapaianTab === 'sas' ? 'SAS' : 'STS';
    if ($('#c-form-title')) $('#c-form-title').textContent = 'Tambah / Ubah Deskripsi Capaian (' + modeLbl + ')';
    const refBox = $('#c-sas-ref-box'), refTxt = $('#c-sas-ref-text');
    if (refBox && refTxt) {
      const kelas = $('#c-kelas')?.value || '', kode = $('#c-mapel')?.value || '';
      const item = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
      const hasSts = Boolean(item && item.capaian && String(item.capaian).trim());
      refBox.classList.toggle('hidden', !hasSts);
      refTxt.textContent = hasSts ? item.capaian : '';
    }
    updateCapaianBtqHint();
    updateCapaianCount();
    draftDirty.capaian = false;
    updateDraftIndicator('capaian');
  }
  function renderCapaianTable() {
    const body = $('#c-table-body'); if (!body) return;
    const isSas = activeCapaianTab === 'sas';
    const allList = CAPAIAN_CACHE || [];
    const list = allList.filter(item => mapelMatchesPhase(item.tampilRapor, isSas ? 'sas' : 'sts'));
    let stsFilled = 0, sasFilled = 0, issueRows = 0;
    const analyzed = list.map(item => {
      const stsText = String(item.capaian || '');
      const sasText = String(item.capaianSas || '');
      const activeText = isSas ? sasText : stsText;
      const hasSts = !!stsText.trim();
      const hasSas = !!sasText.trim();
      const hasActive = !!activeText.trim();
      if (hasSts) stsFilled++;
      if (hasSas) sasFilled++;
      const kSts = hasSts ? analyzeCapaianKaidah(stsText, 25) : null;
      const kSas = hasSas ? analyzeCapaianKaidah(sasText, 30) : null;
      const kActive = isSas ? kSas : kSts;
      const hasIssueActive = Boolean(kActive && !kActive.ok);
      if (hasIssueActive) issueRows++;
      const isDoneOk = isSas
        ? (hasActive && !hasIssueActive)
        : (item.source === 'period' && hasActive && !hasIssueActive);
      return { item, stsText, sasText, activeText, hasSts, hasSas, hasActive, kActive, hasIssueActive, isDoneOk };
    });
    const sum = $('#c-summary');
    if (sum) {
      const activeFilled = isSas ? sasFilled : stsFilled;
      const modeLbl = isSas ? 'SAS' : 'STS';
      sum.textContent = modeLbl + ' ' + activeFilled + '/' + list.length
        + (issueRows ? ' · ' + issueRows + ' cek kaidah' : '');
      sum.className = 'badge ' + (issueRows ? 'badge-warn'
        : list.length && activeFilled === list.length ? 'badge-ok' : 'badge-neutral');
    }
    const filterMode = $('#c-filter')?.value || '';
    const q = ($('#c-search')?.value || '').trim().toLowerCase();
    const matched = analyzed.filter(({ item, activeText, hasSts, hasSas, hasActive, hasIssueActive }) => {
      if (filterMode === 'incomplete' && hasSts && hasSas) return false;
      if (filterMode === 'kaidah' && !hasIssueActive) return false;
      if (filterMode === 'empty' && hasActive) return false;
      if (filterMode === 'ok' && (!hasActive || hasIssueActive)) return false;
      if (!q) return true;
      return item.kelas.toLowerCase().includes(q) || item.nama.toLowerCase().includes(q) ||
        item.kode.toLowerCase().includes(q) || activeText.toLowerCase().includes(q);
    });
    const canMinimizeDone = !filterMode && !q;
    const doneMatched = canMinimizeDone ? matched.filter(x => x.isDoneOk) : [];
    const pendingMatched = canMinimizeDone ? matched.filter(x => !x.isDoneOk) : matched;
    const shown = (canMinimizeDone && !CAPAIAN_SHOW_DONE) ? pendingMatched : pendingMatched.concat(doneMatched);

    const doneBar = $('#c-done-bar'), doneBtn = $('#btn-c-toggle-done'), doneLbl = $('#c-done-label');
    if (doneBar && doneBtn && doneLbl) {
      const showBar = canMinimizeDone && doneMatched.length > 0;
      doneBar.classList.toggle('hidden', !showBar);
      if (showBar) {
        doneBtn.setAttribute('aria-expanded', String(CAPAIAN_SHOW_DONE));
        doneLbl.textContent = (CAPAIAN_SHOW_DONE ? 'Sembunyikan Selesai & Kaidah OK (' : 'Lihat Selesai & Kaidah OK (') + doneMatched.length + ')';
      }
    }

    if (!matched.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-state">' + (list.length ? 'Tidak ada data capaian yang sesuai filter/pencarian.' : 'Belum ada penugasan mata pelajaran.') + '</td></tr>';
      return;
    }
    if (!shown.length && doneMatched.length) {
      body.innerHTML = '<tr><td colspan="5" class="empty-state" style="color:var(--mint-ink)"><i class="fas fa-check-circle mr-1" style="color:var(--mint)" aria-hidden="true"></i> Semua ' + doneMatched.length + ' deskripsi capaian pada tab ini sudah lengkap dan sesuai kaidah. Klik <b>Lihat Selesai &amp; Kaidah OK</b> di bawah jika ingin meninjau ulang.</td></tr>';
      return;
    }
    let html = '';
    shown.forEach(({ item, stsText, activeText, hasSts, hasActive, kActive, hasIssueActive }) => {
      const stCls = isSas
        ? (hasActive ? 'badge-ok' : 'badge-warn')
        : (item.source === 'period' ? 'badge-ok' : item.source === 'legacy' ? 'badge-warn' : 'badge-neutral');
      const stLabel = isSas
        ? (hasActive ? 'SAS ✓' : 'SAS Kosong')
        : (item.source === 'period' ? 'STS ✓' : item.source === 'legacy' ? 'STS Cadangan' : 'STS Kosong');
      const kaidahTag = !hasActive ? ''
        : !hasIssueActive
          ? '<br><span class="badge badge-ok mt-1">Kaidah OK</span>'
          : '<br><span class="badge badge-warn mt-1">Perlu Cek (' + kActive.issues.length + ')</span>';
      const canClear = isSas ? item.sourceSas === 'period' : item.source === 'period';
      const emptyFallback = isSas
        ? (hasSts ? 'Kosong (cetak SAS sementara mengikuti STS: "' + esc(stsText) + '")' : 'Belum diisi')
        : 'Belum diisi';
      const warnHtml = hasActive && kActive && !kActive.ok
        ? '<div class="mt-1 text-xs font-semibold" style="color:var(--amber-ink)">Cek kaidah: ' + esc(kActive.issues.map(i => i.label).join(', ')) + '</div>'
        : '';
      const btqTag = isBtqKode(item.kode)
        ? '<span class="notion-tag ml-1">Auto-Tahfidz</span>'
        : '';
      const phaseTag = (item.tampilRapor && item.tampilRapor !== 'SEMUA')
        ? '<span class="badge badge-neutral ml-1">' + esc(mapelTampilLabel(item.tampilRapor)) + '</span>'
        : '';
        const roCap = isPageReadOnly('p-capaian');
        const capEditIcon = roCap ? 'fa-eye' : (hasActive ? 'fa-pen' : 'fa-plus');
        const capEditTitle = roCap ? 'Lihat deskripsi capaian' : (hasActive ? 'Ubah deskripsi capaian' : 'Isi deskripsi capaian');
        html += '<tr>'
        + '<td class="font-semibold" style="white-space:nowrap">' + esc(item.kelas) + '</td>'
        + '<td><span class="font-semibold">' + esc(item.nama) + '</span>' + btqTag + phaseTag + '<br><span class="mono text-xs text-gray-500">' + esc(item.kode) + '</span></td>'
        + '<td class="text-xs leading-relaxed">'
        + (hasActive ? esc(activeText) : '<span class="italic text-gray-400">' + emptyFallback + '</span>')
        + warnHtml + '</td>'
        + '<td class="center"><div class="flex flex-col items-center gap-1">'
        + '<span class="badge ' + stCls + '">' + stLabel + '</span>'
        + kaidahTag + '</div></td>'
        + '<td class="center" style="white-space:nowrap">'
        + '<button type="button" data-action="editCapaianRow" data-kelas="' + esc(item.kelas) + '" data-kode="' + esc(item.kode) + '" class="btn-secondary btn-icon-only mr-1" title="' + esc(capEditTitle) + '" aria-label="' + esc(capEditTitle) + '"><i class="fas ' + capEditIcon + '" aria-hidden="true"></i></button>'
        + (canClear ? '<button type="button" data-action="clearCapaianRow" data-kelas="' + esc(item.kelas) + '" data-kode="' + esc(item.kode) + '" class="btn-secondary btn-icon-only btn-icon-danger ro-hide" title="Kosongkan deskripsi ini" aria-label="Kosongkan deskripsi capaian"><i class="fas fa-trash-alt" aria-hidden="true"></i></button>' : '')
        + '</td></tr>';
    });
    body.innerHTML = html;
  }
  function toggleCapaianDone() {
    CAPAIAN_SHOW_DONE = !CAPAIAN_SHOW_DONE;
    renderCapaianTable();
  }
  async function loadCapaian(opts) {
    const seq = ++capaianSeq;
    const semester = $('#c-sem')?.value || '';
    const tahunAjaran = $('#c-thn')?.value || '';
    const body = $('#c-table-body');
    if (body && !CAPAIAN_CACHE.length && !(opts && opts.skipFetch)) {
      body.innerHTML = '<tr><td colspan="5">' + buildSkeletonHtml('rows', 4) + '</td></tr>';
    }
    try {
      let res;
      if (opts && opts.skipFetch) {
        res = { items: CAPAIAN_CACHE };
      } else {
        try {
          res = await api('getCapaianList', { semester, tahunAjaran });
        } catch (err) {
          if (err && err.code === 'UNKNOWN_ACTION') {
            const pairs = (DATA.mapel || []).slice().sort((a, b) => a.kelas.localeCompare(b.kelas) || a.nama.localeCompare(b.nama));
            const items = await Promise.all(pairs.map(async m => {
              const teks = await api('getCapaian', { kode: m.kode, kelas: m.kelas, semester, tahunAjaran }).catch(() => '');
              return { kode: m.kode, nama: m.nama, kelas: m.kelas, capaian: teks || '', capaianSas: '', source: teks ? 'period' : 'empty', sourceSas: 'empty' };
            }));
            res = { items };
          } else throw err;
        }
      }
      if (seq !== capaianSeq) return;
      CAPAIAN_CACHE = (res && res.items) || [];
      renderCapaianTable();
      const targetForm = opts && opts.keepForm;
      if (targetForm && targetForm.kelas && targetForm.kode) {
        editCapaianRow({ dataset: { kelas: targetForm.kelas, kode: targetForm.kode } });
      } else if ($('#c-kelas')?.value && $('#c-mapel')?.value) {
        syncCapaianFormFromCache(true);
      } else {
        resetCapaianForm();
      }
      draftSetBaseline('capaian');
      draftOfferRestore('capaian');
    } catch (e) {
      if (seq === capaianSeq) toast(e.message, false);
    }
  }
  async function editCapaianRow(button) {
    const kelas = button?.dataset?.kelas || '';
    const kode = button?.dataset?.kode || '';
    if (!kelas || !kode) return;
    if (draftDirty.capaian && capaianFormLoadedKey && capaianFormLoadedKey !== (kelas + '|' + kode)) {
      if (!(await draftConfirmLeave('capaian', 'Ganti mata pelajaran yang sedang diubah?'))) return;
    }
    const item = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    if ($('#c-kelas')) { $('#c-kelas').value = kelas; updateSubjects(kelas, 'c-mapel'); selectRemember($('#c-kelas')); }
    if ($('#c-mapel')) { $('#c-mapel').value = kode; selectRemember($('#c-mapel')); }
    capaianFormLoadedKey = kelas + '|' + kode;
    const existingSts = item ? (item.capaian || '') : '';
    const existingSas = item ? (item.capaianSas || '') : '';
    if ($('#c-text')) $('#c-text').value = existingSts;
    if ($('#c-sas-text')) $('#c-sas-text').value = existingSas;
    const refBox = $('#c-sas-ref-box'), refTxt = $('#c-sas-ref-text');
    if (refBox && refTxt) {
      refBox.classList.toggle('hidden', !existingSts.trim());
      refTxt.textContent = existingSts;
    }
    updateCapaianBtqHint();
    const isSas = activeCapaianTab === 'sas';
    const activeVal = isSas ? existingSas : existingSts;
    if ($('#c-form-title')) {
      $('#c-form-title').textContent = (activeVal ? 'Ubah Capaian ' : 'Isi Capaian ') + (isSas ? 'SAS' : 'STS') + ': ' + kelas + ' — ' + (item ? item.nama : kode);
    }
    updateCapaianCount();
    draftSetBaseline('capaian');
    draftOfferRestore('capaian');
    (isSas ? $('#c-sas-text') : $('#c-text'))?.focus();
    $('#c-form-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function clearCapaianRow(button) {
    if (isPageReadOnly('p-capaian')) return toast('Akun Anda hanya memiliki akses baca pada Input Capaian.', false);
    const kelas = button?.dataset?.kelas || '';
    const kode = button?.dataset?.kode || '';
    if (!kelas || !kode) return;
    if (draftDirty.capaian && capaianFormLoadedKey && capaianFormLoadedKey !== (kelas + '|' + kode)) {
      if (!(await draftConfirmLeave('capaian', 'Ada perubahan capaian pada mapel lain yang belum disimpan. Tetap lanjutkan?'))) return;
    }
    const item = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    const isSas = activeCapaianTab === 'sas';
    const labelMode = isSas ? 'SAS' : 'STS';
    if (!await confirmBar('Kosongkan deskripsi capaian ' + labelMode + ' untuk ' + kode + ' di kelas ' + kelas + '?', 'Kosongkan ' + labelMode)) return;
    setBusy(button, true, 'Menghapus…');
    try {
      const teks = isSas ? (item ? item.capaian || '' : '') : '';
      const teksSas = isSas ? '' : (item ? item.capaianSas || '' : '');
      const semVal = $('#c-sem')?.value || '', thnVal = $('#c-thn')?.value || '';
      await api('saveCapaian', { kode, kelas, teks, teksSas, semester: semVal, tahunAjaran: thnVal });
      if (capaianFormLoadedKey === (kelas + '|' + kode)) draftCommitSaved('capaian');
      else {
        try { sessionStorage.removeItem(draftKeyOf('capaian', [semVal, thnVal, kelas, kode])); } catch (_) {}
      }
      WORKBENCH_CACHE = null;
      if (item) {
        item.capaian = teks;
        item.capaianSas = teksSas;
        if (!isSas) item.source = teks ? 'period' : 'empty';
        else item.sourceSas = teksSas ? 'period' : 'empty';
      }
      await loadCapaian({ skipFetch: true, keepForm: capaianFormLoadedKey === (kelas + '|' + kode) ? { kelas, kode } : undefined });
      safeMsg('c-status', 'Capaian ' + labelMode + ' ' + kode + ' (' + kelas + ') dikosongkan.', true);
    } catch (e) { safeMsg('c-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function autoFixCapaianField(kind) {
    const cfg = CAPAIAN_FIELDS[kind] || CAPAIAN_FIELDS.sts;
    const el = $('#' + cfg.textId); if (!el) return;
    const raw = el.value;
    if (!raw.trim()) return;
    el.value = autoFixCapaianKaidah(raw);
    updateCapaianCount(kind);
    draftTouch('capaian');
    el.focus();
    safeMsg('c-status', 'Deskripsi ' + cfg.label + ' dirapikan otomatis sesuai kaidah. Periksa kembali lalu klik Simpan.', true);
  }
  function autoFixCapaian() { autoFixCapaianField('sts'); }
  function autoFixCapaianSas() { autoFixCapaianField('sas'); }
  function copyStsToSas() {
    const kelas = $('#c-kelas')?.value || '', kode = $('#c-mapel')?.value || '';
    const cached = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    const stsVal = ($('#c-text')?.value || (cached && cached.capaian) || '').trim();
    if (!stsVal) return toast('Deskripsi STS belum diisi untuk disalin.', false);
    if ($('#c-sas-text')) $('#c-sas-text').value = stsVal;
    updateCapaianCount('sas');
    draftTouch('capaian');
    $('#c-sas-text')?.focus();
    safeMsg('c-status', 'Deskripsi STS disalin ke kotak SAS. Silakan sesuaikan cakupan materi akhir semester.', true);
  }
  function renderCapaianKaidahUi(kind) {
    const cfg = CAPAIAN_FIELDS[kind] || CAPAIAN_FIELDS.sts;
    const raw = $('#' + cfg.textId)?.value || '';
    const analysis = analyzeCapaianKaidah(raw, cfg.maxWords || 25);
    const prevEl = $('#' + cfg.previewId);
    const box = $('#' + cfg.boxId);
    const titleEl = $('#' + cfg.titleId);
    const listEl = $('#' + cfg.listId);
    const fixBtn = $('#' + cfg.fixBtnId);
    if (prevEl) {
      if (analysis.empty) {
        const emptyHint = kind === 'sas'
          ? 'Kosong → saat cetak Rapor SAS sementara mengikuti Deskripsi STS.'
          : 'Menunjukkan penguasaan yang sangat baik dalam …';
        prevEl.innerHTML = '<span class="text-gray-500">Pratinjau Rapor ' + cfg.label + ': <em>"' + esc(emptyHint) + '"</em></span>';
      } else {
        prevEl.innerHTML = '<span class="font-semibold">Pratinjau Rapor ' + cfg.label + ':</span> <em>"' + esc(analysis.preview) + '"</em>';
      }
    }
    if (!box || !titleEl || !listEl) return analysis;
    listEl.replaceChildren();
    // Warna TIDAK lagi ditulis inline: inline style mengalahkan CSS bertema
    // sehingga kotak ini tetap pastel terang di Mode Gelap. Kelas .kaidah-*
    // memakai variabel tema (lihat css/app.css).
    if (analysis.empty) {
      box.className = 'mt-2 p-3 rounded-lg text-xs kaidah-box kaidah-neutral';
      titleEl.textContent = kind === 'sas'
        ? 'Opsional: isi deskripsi khusus Akhir Semester (SAS), atau klik "Salin STS" untuk memodifikasi deskripsi STS.'
        : 'Panduan Kaidah: sambung frasa setelah kata "dalam", awali huruf kecil (kecuali singkatan/nama diri), baku EYD V, akhiri titik (.).';
      if (fixBtn) fixBtn.classList.add('hidden');
      return analysis;
    }
    if (analysis.ok) {
      box.className = 'mt-2 p-3 rounded-lg text-xs kaidah-box kaidah-ok';
      titleEl.textContent = 'Kaidah penulisan ' + cfg.label + ' tepat dan siap disambung ke rapor.';
      if (fixBtn) fixBtn.classList.add('hidden');
      return analysis;
    }
    box.className = 'mt-2 p-3 rounded-lg text-xs kaidah-box kaidah-warn';
    titleEl.textContent = 'Catatan kaidah ' + cfg.label + ' (' + analysis.issues.length + '):';
    analysis.issues.forEach(item => {
      const li = document.createElement('li');
      li.textContent = item.detail;
      listEl.appendChild(li);
    });
    if (fixBtn) fixBtn.classList.toggle('hidden', !analysis.canAutoFix);
    return analysis;
  }
  function updateCapaianCount(kind) {
    const targets = kind ? [kind] : ['sts', 'sas'];
    targets.forEach(k => {
      const cfg = CAPAIAN_FIELDS[k];
      const maxWords = cfg.maxWords || 25;
      const analysis = renderCapaianKaidahUi(k);
      const el = $('#' + cfg.countId); if (!el) return;
      el.textContent = analysis.wordCount + '/' + maxWords + ' kata';
      el.className = 'badge ' + (analysis.wordCount > maxWords ? 'badge-bad' : 'badge-neutral');
    });
  }
  async function saveCapaian(button) {
    if (isPageReadOnly('p-capaian')) return toast('Admin hanya memiliki akses baca pada Input Capaian.', false);
    const kode = $('#c-mapel').value, kelas = $('#c-kelas').value;
    if (!kode || !kelas) return toast('Pilih kelas dan mata pelajaran.', false);
    const key = kelas + '|' + kode;
    const cached = (CAPAIAN_CACHE || []).find(x => x.kelas === kelas && x.kode === kode);
    const isSas = activeCapaianTab === 'sas';
    const rawSts = $('#c-text') ? $('#c-text').value : '';
    const rawSas = $('#c-sas-text') ? $('#c-sas-text').value : '';
    const teks = isSas && capaianFormLoadedKey !== key ? (cached ? (cached.capaian || '') : rawSts) : (rawSts || (isSas && cached ? cached.capaian || '' : ''));
    const teksSas = !isSas && capaianFormLoadedKey !== key ? (cached ? (cached.capaianSas || '') : rawSas) : (rawSas || (!isSas && cached ? cached.capaianSas || '' : ''));
    const activeVal = isSas ? teksSas : teks;
    const activeLabel = isSas ? 'SAS' : 'STS';
    const maxWords = isSas ? 30 : 25;
    const aActive = analyzeCapaianKaidah(activeVal, maxWords);
    if (aActive.wordCount > maxWords) return toast('Capaian ' + activeLabel + ' maksimal ' + maxWords + ' kata.', false);
    if (isBtqKode(kode) && BTQ_HAFALAN_RE.test(activeVal)) {
      const okBtq = await confirmBar('Deskripsi BTQ sebaiknya fokus pada kemampuan baca/tajwid, karena kalimat hafalan & tashih santri akan otomatis ditambahkan dari menu Capaian Tahfidz. Tetap simpan teks ini?', 'Tetap Simpan');
      if (!okBtq) return;
    }
    if (!aActive.empty && !aActive.ok) {
      const msg = 'Catatan kaidah ' + activeLabel + ' (' + aActive.issues.map(i => i.label).join('; ') + '). '
        + (aActive.canAutoFix ? 'Klik "Batal" untuk memakai tombol Rapikan Otomatis, atau tetap simpan apa adanya?' : 'Tetap simpan apa adanya?');
      if (!await confirmBar(msg, 'Tetap Simpan')) {
        (isSas ? $('#c-sas-text') : $('#c-text'))?.focus();
        return;
      }
    }
    const mapelLabel = $('#c-mapel option:checked')?.textContent || kode;
    setBusy(button || $('[data-action="saveCapaian"]'), true, 'Menyimpan…');
    try {
      await api('saveCapaian', { kode, kelas, teks, teksSas, semester: $('#c-sem').value, tahunAjaran: $('#c-thn').value });
      WORKBENCH_CACHE = null;
      if (cached) {
        cached.capaian = teks;
        cached.capaianSas = teksSas;
        if (teks) cached.source = 'period';
        if (teksSas) cached.sourceSas = 'period';
      }
      draftCommitSaved('capaian');
      await loadCapaian({ skipFetch: true, keepForm: { kelas, kode } });
      safeMsg('c-status', 'Capaian ' + activeLabel + ' ' + kelas + ' — ' + mapelLabel + ' tersimpan.', true);
    } catch (e) { safeMsg('c-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveCapaian"]'), false); }
  }

  // --------------------------------------------------------- Nilai
  function checkAndLoadNilai() {
    const k=$('#n-kelas').value, m=$('#n-mapel').value, s=$('#n-sem').value, t=$('#n-thn').value;
    if(k&&m&&s&&t) {
      loadNilaiTable(k,m,s,t);
    } else {
      CURRENT_GRADE_ROWS = [];
      gradeDirty = false;
      updateDirtyIndicator();
      $('#n-kpi-strip')?.classList.add('hidden');
      $('#n-draft-banner')?.classList.add('hidden');
      const area = $('#n-table-area');
      if (area) area.innerHTML = '<div class="empty-state">Pilih kelas, mata pelajaran, semester, dan tahun ajaran untuk memuat tabel nilai.</div>';
    }
  }
  function scoreValid(raw) {
    if (raw === '' || raw === null || raw === undefined) return false;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 && n <= 100;
  }
  function computeUhInfo(uhVals) {
    const nums = [];
    (uhVals || []).forEach(v => {
      if (v === '' || v === null || v === undefined) return;
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0 && n <= 100) nums.push(n);
    });
    if (!nums.length) return { count: 0, avg: 0 };
    return { count: nums.length, avg: nums.reduce((a, b) => a + b, 0) / nums.length };
  }
  function getPeriodWeightConfig(semester, tahunAjaran) {
    const map = DATA.bobotPeriode || {};
    const key = String(semester || '') + '|' + String(tahunAjaran || '');
    return map[key] || { mode: 'STANDARD', uh: 4, sts: 1, sas: 1, proyek: 0 };
  }
  function formatWeightFormulaNote(semester, tahunAjaran) {
    const w = getPeriodWeightConfig(semester, tahunAjaran);
    if (w.mode === 'CUSTOM') {
      const pTxt = Number(w.proyek || 0) > 0 ? ', Proyek ' + w.proyek : '';
      return 'Bobot kustom periode ' + semester + ' ' + tahunAjaran + ': UH ' + w.uh + ', STS ' + w.sts + ', SAS ' + w.sas + pTxt + ' (proporsional komponen terisi).';
    }
    return 'Rumus standar: Tengah (4 × rata UH + STS) / 5 · Akhir (2 × rata UH + STS + SAS) / 4.';
  }
  /**
   * Nilai akhir yang tampil live di tabel input & arsip berdasarkan bobot periode bersangkutan.
   * Mengubah bobot pada periode aktif tidak akan mengubah nilai pada periode arsip/lama.
   */
  function hitungAkhir(vals, semester, tahunAjaran, proyekVal, allowMissingSts, forceAkhirPhase) {
    const hasSts = scoreValid(vals[5]);
    const isAkhir = scoreValid(vals[6]);
    if (forceAkhirPhase && !isAkhir) return null;
    if (!hasSts && !(allowMissingSts && isAkhir)) return null;
    const sts = hasSts ? Number(vals[5]) : 0;
    const uh = computeUhInfo(vals.slice(0, 5));
    const sas = isAkhir ? Number(vals[6]) : null;
    const w = getPeriodWeightConfig(semester, tahunAjaran);
    if (w && w.mode === 'CUSTOM') {
      const wUh = uh.count > 0 ? Math.max(0, Number(w.uh || 0)) : 0;
      const wSts = hasSts ? Math.max(0, Number(w.sts || 0)) : 0;
      const wSas = isAkhir ? Math.max(0, Number(w.sas || 0)) : 0;
      const pValid = Number(w.proyek || 0) > 0 && scoreValid(proyekVal);
      const wProyek = pValid ? Math.max(0, Number(w.proyek || 0)) : 0;
      const denom = wUh + wSts + wSas + wProyek;
      if (denom > 0) {
        const numer = (wUh * uh.avg) + (wSts * sts) + (wSas * (sas || 0)) + (wProyek * (pValid ? Number(proyekVal) : 0));
        return Math.round(numer / denom);
      }
      if (isAkhir) return hasSts ? Math.round((sts + sas) / 2) : Math.round(sas);
      return Math.round(sts);
    }
    if (isAkhir) {
      if (hasSts) return Math.round(uh.count > 0 ? ((2 * uh.avg) + sts + sas) / 4 : (sts + sas) / 2);
      return Math.round(uh.count > 0 ? ((2 * uh.avg) + sas) / 3 : sas);
    }
    return Math.round(uh.count > 0 ? (4 * uh.avg + sts) / 5 : sts);
  }
  /** Teks tampilan nilai akhir: '-' bila nilai komponen wajib belum terisi. */
  function teksAkhir(vals, semester, tahunAjaran, proyekVal, allowMissingSts, forceAkhirPhase) {
    const n = hitungAkhir(vals, semester, tahunAjaran, proyekVal, allowMissingSts, forceAkhirPhase);
    return n == null ? '-' : String(n);
  }
  function refreshAfterGradeSave() {
    if (USER && (USER.role === 'Guru Mapel' || USER.role === 'Wali Kelas')) return loadWorkbench();
    return loadDash();
  }
  async function refreshInitialData() {
    try {
      const fresh = await api('getInitialData', {}, { silent: true });
      if (fresh) { DATA = fresh; applyPeriods(); popDrops(true); promotionOptions(); saveBootCache(); }
    } catch (_) { /* abaikan — UI tetap bisa dipakai */ }
  }
  function gradeDraftKey() {
    const k = $('#n-kelas')?.value, m = $('#n-mapel')?.value, s = $('#n-sem')?.value, t = $('#n-thn')?.value;
    return (k && m && s && t) ? 'rDraft.2.' + activeNilaiMode + '.' + k + '|' + m + '|' + s + '|' + t : '';
  }
  function isProyekEnabled(semester, tahunAjaran) {
    const w = getPeriodWeightConfig(semester, tahunAjaran);
    return w.mode === 'CUSTOM' && Number(w.proyek || 0) > 0;
  }
  function extractRowScores(row) {
    const get = cls => {
      if (activeNilaiMode === 'sts' && cls === 'sas') return '';
      const el = row.querySelector('.' + cls);
      if (el) return el.value ?? '';
      return row.dataset['saved' + cls.charAt(0).toUpperCase() + cls.slice(1)] ?? '';
    };
    return {
      vals: [get('uh1'), get('uh2'), get('uh3'), get('uh4'), get('uh5'), get('sts'), get('sas')],
      proyek: get('proyek')
    };
  }
  function updateUploadColsNote(hasProyek) {
    const el = $('#n-upload-cols-note'); if (!el) return;
    if (activeNilaiMode === 'sas') {
      el.innerHTML = '<strong>Format Kolom Excel (Mode SAS · Mulai A1):</strong><br>'
        + '<code>1.NIS</code> | <code>2.Nama</code> | <code>3.UH1</code>–<code>7.UH5</code> | <code>8.STS (terkunci ≥ 80)</code> | <code>9.SAS</code>'
        + (hasProyek ? ' | <code>10.Proyek (opsional)</code>' : '')
        + '<br><span class="text-xs" style="color:var(--ink-3)">Catatan Mode SAS: nilai STS ≥ 80 dan UH 1–5 yang sudah terisi sebelumnya terkunci dan diabaikan saat upload; nilai STS &lt; 80 (remidi) &amp; UH kosong tetap tersimpan.</span>';
      return;
    }
    el.innerHTML = '<strong>Format Kolom Excel Wajib (Mode STS · Mulai A1):</strong><br>'
      + '<code>1.NIS</code> | <code>2.Nama</code> | <code>3.UH1</code> | <code>4.UH2</code> | <code>5.UH3</code> | <code>6.UH4</code> | <code>7.UH5</code> | <code>8.STS</code>'
      + (hasProyek ? ' | <code>9.Proyek</code>' : '');
  }
  function saveGradeDraft() {
    const key = gradeDraftKey(); if (!key) return;
    try {
      const map = {};
      $$('#n-table-area tr[data-nis]').forEach(row => {
        const nis = row.dataset.nis;
        const vals = {};
        ['uh1','uh2','uh3','uh4','uh5','sts','sas','proyek'].forEach(c => {
          const inp = row.querySelector('.' + c);
          if (inp && !inp.disabled) vals[c] = inp.value;
        });
        map[nis] = vals;
      });
      sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), rows: map }));
    } catch (_) {}
  }
  function clearGradeDraft() {
    const key = gradeDraftKey();
    if (key) { try { sessionStorage.removeItem(key); } catch (_) {} }
    $('#n-draft-banner')?.classList.add('hidden');
  }
  function checkGradeDraft() {
    const banner = $('#n-draft-banner'); if (!banner) return;
    banner.classList.add('hidden');
    const key = gradeDraftKey(); if (!key) return;
    try {
      const raw = sessionStorage.getItem(key); if (!raw) return;
      const draft = JSON.parse(raw); if (!draft || !draft.rows) return;
      let diffs = 0;
      $$('#n-table-area tr[data-nis]').forEach(row => {
        const d = draft.rows[row.dataset.nis]; if (!d) return;
        ['uh1','uh2','uh3','uh4','uh5','sts','sas','proyek'].forEach(c => {
          const inp = row.querySelector('.' + c);
          if (inp && !inp.disabled && d[c] !== undefined && String(d[c]) !== String(inp.value)) diffs++;
        });
      });
      if (diffs > 0) {
        $('#n-draft-text').textContent = 'Ditemukan draft perubahan lokal (' + diffs + ' sel berbeda dari data server).';
        banner.classList.remove('hidden');
      } else {
        sessionStorage.removeItem(key);
      }
    } catch (_) {}
  }
  function restoreGradeDraft() {
    const key = gradeDraftKey(); if (!key) return;
    try {
      const raw = sessionStorage.getItem(key); if (!raw) return;
      const draft = JSON.parse(raw); if (!draft || !draft.rows) return;
      $$('#n-table-area tr[data-nis]').forEach(row => {
        const d = draft.rows[row.dataset.nis]; if (!d) return;
        ['uh1','uh2','uh3','uh4','uh5','sts','sas','proyek'].forEach(c => {
          const inp = row.querySelector('.' + c);
          if (inp && !inp.disabled && d[c] !== undefined) {
            const rawVal = String(d[c]);
            inp.value = rawVal;
            const num = rawVal === '' ? null : Number(rawVal);
            inp.classList.toggle('input-invalid', rawVal !== '' && (!Number.isFinite(num) || num < 0 || num > 100));
          }
        });
        const cell = row.querySelector('.akhir-cell');
        if (cell) {
          const rs = extractRowScores(row);
          cell.textContent = teksAkhir(rs.vals, $('#n-sem')?.value, $('#n-thn')?.value, rs.proyek, isCurrentNilaiSasOnly(), activeNilaiMode === 'sas');
        }
      });
      gradeDirty = true; updateDirtyIndicator();
      updateGradeKpiStrip();
      $('#n-draft-banner')?.classList.add('hidden');
      toast('Draft lokal dipulihkan. Jangan lupa klik Simpan Nilai.', true);
    } catch (_) {}
  }
  function discardGradeDraft() {
    clearGradeDraft();
    toast('Draft lokal dibuang.', true);
  }
  function updateGradeKpiStrip() {
    const strip = $('#n-kpi-strip'); if (!strip) return;
    const rows = $$('#n-table-area tr[data-nis]');
    if (!rows.length) { strip.classList.add('hidden'); strip.replaceChildren(); return; }
    let stsCount = 0, sasCount = 0, remidiCount = 0, sumAkhir = 0, nAkhir = 0;
    rows.forEach(row => {
      const rs = extractRowScores(row);
      if (scoreValid(rs.vals[5])) {
        stsCount++;
        if (Number(rs.vals[5]) < 80) remidiCount++;
      }
      if (scoreValid(rs.vals[6])) sasCount++;
      const akhirTxt = row.querySelector('.akhir-cell')?.textContent;
      if (akhirTxt && akhirTxt !== '-' && Number.isFinite(Number(akhirTxt))) {
        sumAkhir += Number(akhirTxt);
        nAkhir++;
      }
    });
    const avgClass = nAkhir ? (sumAkhir / nAkhir).toFixed(1) : '—';
    const sasOnlyMapel = isCurrentNilaiSasOnly();
    const items = [
      ['Total Siswa', rows.length + ' siswa', 'info'],
      sasOnlyMapel
        ? ['Jadwal Rapor', 'Khusus SAS', 'info']
        : ['STS Terisi', stsCount + ' / ' + rows.length, stsCount === rows.length ? 'ok' : 'warn'],
      activeNilaiMode === 'sas'
        ? ['SAS Terisi', sasCount + ' / ' + rows.length, sasCount === rows.length ? 'ok' : 'warn']
        : ['Mode Input', 'Tengah Semester (STS)', 'info'],
      ...(activeNilaiMode === 'sas' && !sasOnlyMapel && remidiCount > 0 ? [['Remidi STS (<80)', remidiCount + ' siswa', 'warn']] : []),
      ['Rata-Rata Kelas', avgClass, '']
    ];
    strip.innerHTML = items.map(([lbl, val, cls]) =>
      '<div class="kpi-chip ' + cls + '"><div class="kpi-label">' + esc(lbl) + '</div><div class="kpi-value">' + esc(val) + '</div></div>'
    ).join('');
    strip.classList.remove('hidden');
  }
  async function switchNilaiDocTab(mode, silent) {
    const next = mode === 'sas' ? 'sas' : 'sts';
    if (!silent && next !== getActiveAssessmentPhase()) return;
    if (!silent && next === activeNilaiMode) return;
    if (!silent && gradeDirty && !pendingSave) {
      const ok = await confirmBar('Ada perubahan nilai yang belum disimpan. Tetap beralih ke Mode ' + (next === 'sas' ? 'SAS' : 'STS') + '?');
      if (!ok) return;
      gradeDirty = false;
      updateDirtyIndicator();
    }
    activeNilaiMode = next;
    const isSas = activeNilaiMode === 'sas';
    $('#nilai-doc-sts')?.setAttribute('aria-selected', String(!isSas));
    $('#nilai-doc-sas')?.setAttribute('aria-selected', String(isSas));
    scheduleTabSync();
    const s = $('#n-sem')?.value || '', t = $('#n-thn')?.value || '';
    const proyekOn = isProyekEnabled(s, t) || (CURRENT_GRADE_ROWS || []).some(r => r.proyek !== '' && r.proyek !== undefined);
    updateUploadColsNote(proyekOn);
    if (!silent && $('#n-kelas')?.value && $('#n-mapel')?.value && s && t) {
      if (CURRENT_GRADE_ROWS.length) renderNilaiTableRows(CURRENT_GRADE_ROWS, s, t);
      else checkAndLoadNilai();
    }
  }
  function isUhLockedInRow(rowObj, key) {
    if (!rowObj || !scoreValid(rowObj[key])) return false;
    if (Array.isArray(rowObj.lockedUhs)) return rowObj.lockedUhs.indexOf(key) >= 0;
    return true;
  }
  function updateUhLockAdminBar(data) {
    const bar = $('#n-uh-lock-bar');
    if (!bar) return;
    const show = !!(USER && USER.role === 'Admin' && activeNilaiMode === 'sas' && Array.isArray(data) && data.length && !isCurrentNilaiSasOnly());
    bar.classList.toggle('hidden', !show);
    if (!show) return;
    const lockedSet = new Set();
    data.forEach(r => {
      ['uh1','uh2','uh3','uh4','uh5'].forEach(k => {
        if (isUhLockedInRow(r, k)) lockedSet.add(k);
      });
    });
    ['uh1','uh2','uh3','uh4','uh5'].forEach(k => {
      const cb = $('#uh-lock-' + k);
      if (cb) cb.checked = lockedSet.has(k);
    });
    if ($('#n-uh-lock-status')) $('#n-uh-lock-status').textContent = '';
  }
  async function applyUhLocks(button) {
    if (!USER || USER.role !== 'Admin') return toast('Hanya Admin yang dapat mengubah kunci UH STS.', false);
    let f; try { f = getGradeFilters(); } catch (e) { return toast(e.message, false); }
    const lockedCols = ['uh1','uh2','uh3','uh4','uh5'].filter(k => $('#uh-lock-' + k)?.checked);
    const labelTxt = lockedCols.length ? lockedCols.map(k => k.toUpperCase()).join(', ') : 'Tidak ada (semua UH terbuka)';
    if (!await confirmBar('Terapkan kunci UH STS untuk ' + f.mn + ' kelas ' + f.k + ' → ' + labelTxt + '?', 'Terapkan Kunci UH')) return;
    setBusy(button || $('[data-action="applyUhLocks"]'), true, 'Menerapkan…');
    try {
      const res = await api('setUhLockColumns', { kelas: f.k, kodeMapel: f.m, semester: f.s, tahunAjaran: f.t, lockedCols });
      await loadNilaiTable(f.k, f.m, f.s, f.t);
      safeMsg('n-uh-lock-status', 'Kunci UH diperbarui (' + (res.updated || 0) + ' siswa): ' + labelTxt + '.', true);
    } catch (e) {
      safeMsg('n-uh-lock-status', e.message, false);
    } finally {
      setBusy(button || $('[data-action="applyUhLocks"]'), false);
    }
  }
  async function runBulkUnlockUhByTimestamp(scopeAll, button) {
    if (!USER || USER.role !== 'Admin') return toast('Hanya Admin yang dapat membuka kunci massal UH STS.', false);
    const s = $('#n-sem')?.value || '', t = $('#n-thn')?.value || '';
    const kode = $('#n-mapel')?.value || '';
    const namaMapel = $('#n-mapel option:checked')?.textContent || kode;
    if (!s || !t) return toast('Periode semester & tahun ajaran belum tersedia.', false);
    if (!scopeAll && !kode) return toast('Pilih mata pelajaran terlebih dahulu.', false);
    const targetTxt = scopeAll ? 'SEMUA mata pelajaran di seluruh kelas' : ('mata pelajaran ' + namaMapel + ' di seluruh kelas');
    if (!await confirmBar('Buka kunci massal semua nilai UH untuk ' + targetTxt + ' pada baris dengan Timestamp > Tanggal Rapor STS (baris <= Tgl STS tetap terkunci)?', 'Buka Kunci Massal')) return;
    setBusy(button, true, 'Memproses…');
    try {
      const res = await api('bulkUnlockUhByStsTimestamp', {
        semester: s, tahunAjaran: t,
        kodeMapel: scopeAll ? 'ALL' : kode
      });
      if ($('#n-kelas')?.value && kode) await loadNilaiTable($('#n-kelas').value, kode, s, t);
      safeMsg('n-uh-lock-status', 'Buka kunci massal selesai (batas ' + res.cutoffDate + '): ' + (res.unlockedRows || 0) + ' baris pasca-STS dibuka, ' + (res.lockedPreStsRows || 0) + ' baris pra-STS tetap terkunci (' + (res.updated || 0) + ' diperbarui).', true);
    } catch (e) {
      safeMsg('n-uh-lock-status', e.message, false);
    } finally {
      setBusy(button, false);
    }
  }
  function bulkUnlockUhMapel(button) { return runBulkUnlockUhByTimestamp(false, button || $('[data-action="bulkUnlockUhMapel"]')); }
  function bulkUnlockUhAll(button) { return runBulkUnlockUhByTimestamp(true, button || $('[data-action="bulkUnlockUhAll"]')); }
  function renderNilaiTableRows(data, s, t) {
    const area = $('#n-table-area');
    if (!area) return;
    const isSas = activeNilaiMode === 'sas';
    const proyekOn = isProyekEnabled(s, t) || (data || []).some(r => r.proyek !== '' && r.proyek !== undefined);
    updateUploadColsNote(proyekOn);
    const sasOnlyMapel = isCurrentNilaiSasOnly();
    updateUhLockAdminBar(data);
    if (!data || !data.length) { area.innerHTML = '<div class="empty-state">Belum ada siswa pada kelas ini.</div>'; return; }
    const tableMinWidth = (isSas && proyekOn) ? 880 : (isSas || proyekOn) ? 810 : 740;
    let html = '<table class="data-table" style="min-width:' + tableMinWidth + 'px"><thead><tr><th rowspan="2" class="sticky sticky-end">Nama Siswa</th><th colspan="5" class="center">Ulangan Harian</th>'
      + '<th rowspan="2" class="center col-sts">STS' + (isSas ? ' <span class="lock-badge" title="Nilai STS ≥ 80 terkunci pada Mode SAS (nilai &lt; 80 terbuka untuk remidi)"><i class="fas fa-lock" aria-hidden="true"></i></span>' : '') + '</th>'
      + (isSas ? '<th rowspan="2" class="center col-sas">SAS</th>' : '')
      + (proyekOn ? '<th rowspan="2" class="center" style="box-shadow:inset 3px 0 0 #8B5CF6">Proyek</th>' : '')
      + '<th rowspan="2" class="center">Nilai Akhir ' + (isSas ? 'SAS' : 'STS') + '</th></tr><tr><th class="center">1</th><th class="center">2</th><th class="center">3</th><th class="center">4</th><th class="center">5</th></tr></thead><tbody>';
    data.forEach(r => {
      html += '<tr data-nis="' + esc(r.nis) + '" data-saved-sas="' + esc(r.sas ?? '') + '">'
        + '<td class="sticky sticky-end" style="white-space:nowrap"><span class="font-semibold" title="' + esc(r.nama) + '">' + esc(r.nama) + '</span><span class="mono text-xs text-gray-500 font-normal">' + esc(r.nis) + '</span></td>';
      [1,2,3,4,5].forEach(i => {
        const val = r['uh' + i] ?? '';
        const lockedUh = isSas && isUhLockedInRow(r, 'uh' + i);
        html += '<td class="center" style="padding:.4rem .3rem"><input type="number" inputmode="decimal" class="grade-input uh' + i + (lockedUh ? ' grade-locked' : '') + '"'
          + ' value="' + esc(val) + '" data-original-value="' + esc(val) + '" min="0" max="100" step="0.01"'
          + (lockedUh ? ' disabled title="UH ' + i + ' dari periode STS (terkunci di Mode SAS)"' : '')
          + ' aria-label="UH ' + i + ' — ' + esc(r.nama) + (lockedUh ? ' (terkunci)' : '') + '"></td>';
      });
      const stsLocked = (isSas && scoreValid(r.sts) && Number(r.sts) >= 80) || (sasOnlyMapel && !scoreValid(r.sts));
      const stsTitle = sasOnlyMapel && !scoreValid(r.sts)
        ? 'Mapel khusus Rapor SAS (tidak memakai nilai STS)'
        : isSas
          ? (stsLocked ? 'Nilai STS (≥ 80) terkunci pada Mode SAS' : (scoreValid(r.sts) ? 'Nilai STS < 80 terbuka untuk remidi di Mode SAS' : 'Nilai STS belum terisi (terbuka di Mode SAS)'))
          : '';
      html += '<td class="center col-sts" style="padding:.4rem .3rem"><input type="number" inputmode="decimal" class="grade-input sts' + (stsLocked ? ' grade-locked' : '') + '"'
        + ' value="' + esc(r.sts ?? '') + '" data-original-value="' + esc(r.sts ?? '') + '" min="0" max="100" step="0.01"'
        + (sasOnlyMapel && !scoreValid(r.sts) ? ' placeholder="—"' : '')
        + (stsLocked ? ' disabled title="' + esc(stsTitle) + '"' : (stsTitle ? ' title="' + esc(stsTitle) + '"' : ''))
        + ' aria-label="STS — ' + esc(r.nama) + (stsLocked ? ' (terkunci)' : (isSas && scoreValid(r.sts) ? ' (remidi)' : '')) + '"></td>';
      if (isSas) {
        html += '<td class="center col-sas" style="padding:.4rem .3rem"><input type="number" inputmode="decimal" class="grade-input sas"'
          + ' value="' + esc(r.sas ?? '') + '" data-original-value="' + esc(r.sas ?? '') + '" min="0" max="100" step="0.01"'
          + ' aria-label="SAS — ' + esc(r.nama) + '"></td>';
      }
      if (proyekOn) {
        html += '<td class="center" style="padding:.4rem .3rem;box-shadow:inset 3px 0 0 #8B5CF6"><input type="number" inputmode="decimal" class="grade-input proyek"'
          + ' value="' + esc(r.proyek ?? '') + '" data-original-value="' + esc(r.proyek ?? '') + '" min="0" max="100" step="0.01"'
          + ' aria-label="Proyek — ' + esc(r.nama) + '"></td>';
      }
      const akhirVals = [r.uh1, r.uh2, r.uh3, r.uh4, r.uh5, r.sts, isSas ? r.sas : ''];
      html += '<td class="center akhir-cell font-semibold" style="padding:.4rem .3rem" aria-label="Nilai akhir — ' + esc(r.nama) + '">'
        + esc(teksAkhir(akhirVals, s, t, r.proyek, sasOnlyMapel, isSas)) + '</td></tr>';
    });
    area.innerHTML = html + '</tbody></table>';
    if (isPageReadOnly('p-nilai')) applyReadOnlyContainer('#n-table-area', 'p-nilai');
    gradeDirty = false; updateDirtyIndicator();
    updateGradeKpiStrip();
    checkGradeDraft();
  }
  async function loadNilaiTable(k,m,s,t) {
    const seq = ++nilaiSeq;
    nLastFilters = { k, m, s, t };
    CURRENT_GRADE_ROWS = [];
    const area=$('#n-table-area'); area.innerHTML = buildSkeletonHtml('rows', 6);
    $('#n-kpi-strip')?.classList.add('hidden');
    $('#n-draft-banner')?.classList.add('hidden');
    try {
      const data = await api('getDataNilaiInput',{kelas:k,kodeMapel:m,semester:s,tahunAjaran:t});
      if (seq !== nilaiSeq) return;
      CURRENT_GRADE_ROWS = Array.isArray(data) ? data : [];
      renderNilaiTableRows(CURRENT_GRADE_ROWS, s, t);
    } catch(e) {
      if (seq !== nilaiSeq) return;
      CURRENT_GRADE_ROWS = [];
      area.innerHTML='<div class="empty-state bad" role="alert">'+esc(e.message)+'</div>';
    }
  }
  function getGradeFilters() {
    const k=$('#n-kelas').value,m=$('#n-mapel').value,s=$('#n-sem').value,t=$('#n-thn').value;
    if(!k||!m||!s||!t) throw new Error('Lengkapi filter kelas, mapel, semester, dan tahun.');
    return { k,m,mn:$('#n-mapel option:checked')?.textContent||m,s,t };
  }
  function readGradeRows(filters) {
    return $$('#n-table-area tr[data-nis]').map(row=>{
      const out={nis:row.dataset.nis,kelas:filters.k,kodeMapel:filters.m,sem:filters.s,tahun:filters.t};
      ['uh1','uh2','uh3','uh4','uh5','sts','sas','proyek'].forEach(k=>{
        const input=row.querySelector('.'+k);
        if (!input || input.disabled) return;
        const value=input.value;
        if(value!=='') out[k]=Number(value);
        else if(input.dataset.originalValue && input.dataset.originalValue!=='') out[k]=null;
      });
      return out;
    });
  }
  function updateDirtyIndicator() {
    const el = $('#n-dirty');
    if (!el) return;
    el.textContent = gradeDirty ? 'Ada perubahan belum disimpan' : 'Semua perubahan tersimpan';
    // Kelas .is-dirty memakai variabel tema — kontras & Mode Gelap terjaga
    // (sebelumnya text-orange-600: 3,56:1 di atas putih, gagal AA).
    el.classList.toggle('is-dirty', gradeDirty);
  }
  async function saveNilaiManual(button) {
    if (isPageReadOnly('p-nilai')) return toast('Akun Anda hanya memiliki akses baca pada Input Nilai.', false);
    let f; try { f=getGradeFilters(); } catch(e) { return toast(e.message,false); }
    const invalid=$$('#n-table-area .input-invalid'); if(invalid.length) { invalid[0].focus(); return toast('Nilai harus di antara 0 dan 100.',false); }
    if(!gradeDirty) return toast('Tidak ada perubahan nilai.',true);
    const modeLabel = activeNilaiMode === 'sas' ? 'SAS' : 'STS';
    if(!await confirmBar('Simpan nilai ' + modeLabel + ' ' + f.mn + ' untuk kelas ' + f.k + '?', 'Simpan Nilai ' + modeLabel)) return;
    const rows=readGradeRows(f); pendingSave=true; setBusy(button||$('[data-action="saveNilaiManual"]'),true,'Menyimpan…');
    try {
      const r=await api('saveNilaiSiswa',{rows, mode: activeNilaiMode});
      $$('#n-table-area input[type=number]:not(:disabled)').forEach(inp => { inp.dataset.originalValue = inp.value; });
      clearGradeDraft();
      gradeDirty=false;
      let freshRows = null;
      try {
        const d = await api('getDataNilaiInput',{kelas:f.k,kodeMapel:f.m,semester:f.s,tahunAjaran:f.t});
        if (Array.isArray(d)) freshRows = d;
      } catch (_) {}
      if (freshRows) {
        CURRENT_GRADE_ROWS = freshRows;
        if (activeNilaiMode === 'sas') renderNilaiTableRows(CURRENT_GRADE_ROWS, f.s, f.t);
      } else if (activeNilaiMode === 'sas') {
        $$('#n-table-area tr[data-nis]').forEach(tr => {
          const stsInp = tr.querySelector('.sts');
          if (stsInp && !stsInp.disabled && scoreValid(stsInp.value) && Number(stsInp.value) >= 80) {
            stsInp.disabled = true;
            stsInp.classList.add('grade-locked');
            stsInp.title = 'Nilai STS (≥ 80) terkunci pada Mode SAS';
          }
        });
      }
      safeMsg('n-status-m',r.saved+' nilai ('+modeLabel+') diproses; '+r.duplicatesRemoved+' duplikat dibersihkan.',true);
      WORKBENCH_CACHE = null;
    }
    catch(e) { safeMsg('n-status-m',e.message,false); }
    finally { pendingSave=false; setBusy(button||$('[data-action="saveNilaiManual"]'),false); updateDirtyIndicator(); }
  }

  async function uploadNilai(button) {
    if (isPageReadOnly('p-nilai')) return toast('Akun Anda hanya memiliki akses baca pada Input Nilai.', false);
    let f; try { f=getGradeFilters(); } catch(e) { return toast(e.message,false); }
    const file=$('#n-file').files[0]; if(!file) return toast('Pilih file Excel terlebih dahulu.',false);
    if(file.size>5*1024*1024) return toast('Ukuran file maksimal 5 MB.',false);
    const probEl = $('#upload-problems');
    if (probEl) { probEl.replaceChildren(); probEl.classList.add('hidden'); }
    setBusy(button||$('[data-action="uploadNilai"]'),true,'Membaca Excel…');
    try {
      const buffer=await file.arrayBuffer(); const wb=XLSX.read(buffer,{type:'array'});
      if(!wb.SheetNames.length) throw new Error('File Excel tidak memiliki worksheet.');
      const rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,defval:''});
      if(rows.length<2) throw new Error('Tidak ditemukan baris data setelah header.');
      const isSas = activeNilaiMode === 'sas';
      const sasOnlyMapel = isCurrentNilaiSasOnly();
      const [students, existing] = await Promise.all([
        api('getSiswaByKelas',{kelas:f.k}),
        api('getDataNilaiInput',{kelas:f.k,kodeMapel:f.m,semester:f.s,tahunAjaran:f.t})
      ]);
      const validNis=new Set(students.map(s=>String(s.nis)));
      const existingByNis = {};
      (existing || []).forEach(x => { existingByNis[String(x.nis)] = x; });
      const hdr = (rows[0] || []).map(h => String(h || '').trim());
      const findHdrCol = re => hdr.findIndex(h => re.test(h));
      const hdrMap = {
        uh1: findHdrCol(/^uh\s*1$/i),
        uh2: findHdrCol(/^uh\s*2$/i),
        uh3: findHdrCol(/^uh\s*3$/i),
        uh4: findHdrCol(/^uh\s*4$/i),
        uh5: findHdrCol(/^uh\s*5$/i),
        sts: findHdrCol(/^sts$/i),
        sas: findHdrCol(/^sas$/i),
        proyek: findHdrCol(/^proyek(\s*\/\s*sas)?$/i)
      };
      const proyekOn = isProyekEnabled(f.s, f.t);
      const normC = v => {
        const s = (v === null || v === undefined) ? '' : String(v).trim();
        if (s === '') return '';
        const n = Number(s);
        return Number.isFinite(n) ? String(n) : s;
      };
      const parsed=[]; const problems=[];
      let skippedLockedCount = 0;
      rows.slice(1).forEach((row,i)=>{
        if(row[0]===undefined || row[0]===null || String(row[0]).trim()==='') return;
        const nis=String(row[0]).trim();
        if(!validNis.has(nis)) { problems.push('Baris '+(i+2)+': NIS '+nis+' tidak ada di kelas '+f.k); return; }
        const prev = existingByNis[nis] || {};
        const item={nis,kelas:f.k,kodeMapel:f.m,sem:f.s,tahun:f.t};
        let rowHasError = false;
        const keys = isSas
          ? (proyekOn ? ['uh1','uh2','uh3','uh4','uh5','sts','sas','proyek'] : ['uh1','uh2','uh3','uh4','uh5','sts','sas'])
          : (proyekOn ? ['uh1','uh2','uh3','uh4','uh5','sts','proyek'] : ['uh1','uh2','uh3','uh4','uh5','sts']);
        const stsLocked = (isSas && scoreValid(prev.sts) && Number(prev.sts) >= 80) || (sasOnlyMapel && !scoreValid(prev.sts));
        keys.forEach((key,j)=>{
          const fallbackIdx = (!isSas && key === 'proyek') ? 8 : (j + 2);
          const colIdx = hdrMap[key] >= 0 ? hdrMap[key] : fallbackIdx;
          if ((key === 'sts' && stsLocked) || (isSas && key.startsWith('uh') && isUhLockedInRow(prev, key))) {
            const cellNorm = normC(row[colIdx]);
            if (cellNorm !== '' && cellNorm !== normC(prev[key])) {
              skippedLockedCount++;
            }
            return;
          }
          const raw=(row[colIdx]===null||row[colIdx]===undefined)?'':String(row[colIdx]).trim();
          if(raw==='') return;
          const n=Number(raw);
          if(!Number.isFinite(n)||n<0||n>100) {
            problems.push('Baris '+(i+2)+' ('+nis+'): '+key.toUpperCase()+' harus 0–100');
            rowHasError = true;
          } else {
            item[key]=n;
          }
        });
        if (!rowHasError) parsed.push(item);
      });
      if(problems.length) {
        renderUploadProblems(problems);
        if(!parsed.length) throw new Error('Tidak ada baris valid untuk diupload.');
        setBusy(button||$('[data-action="uploadNilai"]'),false);
        const ok = await confirmBar(problems.length+' masalah ditemukan. Tetap simpan '+parsed.length+' baris valid?\n\n'+problems.slice(0,10).join('\n'), 'Simpan yang Valid');
        if(!ok) return;
        setBusy(button||$('[data-action="uploadNilai"]'),true,'Menyimpan…');
      } else {
        if(!parsed.length) throw new Error('Tidak ada baris valid untuk diupload.');
        setBusy(button||$('[data-action="uploadNilai"]'),false);
        const modeTxt = isSas ? 'Mode SAS (STS & UH terisi dipertahankan)' : 'Mode STS';
        const ok = await confirmBar('Simpan '+parsed.length+' baris nilai '+f.mn+' kelas '+f.k+' ['+modeTxt+']?', 'Simpan Nilai');
        if(!ok) return;
        setBusy(button||$('[data-action="uploadNilai"]'),true,'Menyimpan…');
      }
      const result=await api('saveNilaiSiswa',{rows:parsed, mode: activeNilaiMode});
      const skipMsg = skippedLockedCount ? ' ('+skippedLockedCount+' sel STS/UH terisi dilewati).' : '';
      safeMsg('n-status-u',result.saved+' nilai tersimpan.'+skipMsg,true); clearGradeDraft(); gradeDirty=false; WORKBENCH_CACHE = null; if ($('#n-file')) $('#n-file').value = ''; await loadNilaiTable(f.k,f.m,f.s,f.t);
    } catch(e) { safeMsg('n-status-u',e.message,false); }
    finally { setBusy(button||$('[data-action="uploadNilai"]'),false); }
  }
  async function downloadGradeTemplate(button) {
    let f; try { f = getGradeFilters(); } catch(e) { return toast(e.message, false); }
    setBusy(button||$('[data-action="downloadGradeTemplate"]'), true, 'Membuat template…');
    try {
      const isSas = activeNilaiMode === 'sas';
      const curMatch = nLastFilters && nLastFilters.k === f.k && nLastFilters.m === f.m && nLastFilters.s === f.s && nLastFilters.t === f.t && CURRENT_GRADE_ROWS.length;
      const [siswa, existing] = await Promise.all([
        api('getSiswaByKelas', { kelas: f.k }),
        curMatch ? Promise.resolve(CURRENT_GRADE_ROWS) : api('getDataNilaiInput',{kelas:f.k,kodeMapel:f.m,semester:f.s,tahunAjaran:f.t}).catch(() => [])
      ]);
      if (!siswa || !siswa.length) { toast('Belum ada siswa pada kelas ' + f.k + '.', false); return; }
      const byNis = {};
      (existing || []).forEach(r => { byNis[String(r.nis)] = r; });
      const refRows = curMatch ? (CURRENT_GRADE_ROWS || []) : (existing || []);
      const withProyek = isProyekEnabled(f.s, f.t) || refRows.some(r => r.proyek !== '' && r.proyek !== null && r.proyek !== undefined);
      const header = isSas
        ? ['NIS','Nama','UH1','UH2','UH3','UH4','UH5','STS','SAS'].concat(withProyek ? ['Proyek'] : [])
        : ['NIS','Nama','UH1','UH2','UH3','UH4','UH5','STS'].concat(withProyek ? ['Proyek'] : []);
      const aoa = [header, ...siswa.map(s => {
        const prev = byNis[String(s.nis)] || {};
        const row = [String(s.nis), s.nama, prev.uh1 ?? '', prev.uh2 ?? '', prev.uh3 ?? '', prev.uh4 ?? '', prev.uh5 ?? '', prev.sts ?? ''];
        if (isSas) row.push(prev.sas ?? '');
        if (withProyek) row.push(prev.proyek ?? '');
        return row;
      })];
      const sheet = XLSX.utils.aoa_to_sheet(aoa);
      const wb = XLSX.utils.book_new();
      const sheetName = ('Nilai ' + f.k + ' ' + f.mn).slice(0, 31);
      XLSX.utils.book_append_sheet(wb, sheet, sheetName);
      const file = 'template-nilai-' + activeNilaiMode + '-' + f.m + '-' + f.k.replace(/\s+/g, '-') + '.xlsx';
      XLSX.writeFile(wb, file);
      safeMsg('n-status-u', 'Template ' + file + ' terunduh (' + siswa.length + ' siswa).', true);
    } catch(e) { toast(e.message, false); }
    finally { setBusy(button||$('[data-action="downloadGradeTemplate"]'), false); }
  }
  function renderUploadProblems(list) {
    const el=$('#upload-problems'); if(!el) return;
    el.replaceChildren(); const ul=document.createElement('ul');
    list.slice(0,50).forEach(m=>{const li=document.createElement('li');li.textContent=m;ul.appendChild(li);});
    el.appendChild(ul); el.classList.remove('hidden');
  }

  function applyReadOnlyContainer(sel, pageId) {
    const el = $(sel); if (!el) return;
    const pid = pageId || el.closest('.page-section')?.id || '';
    if (!isPageReadOnly(pid, USER)) return;
    el.querySelectorAll('input, select, textarea').forEach(inp => { inp.disabled = true; });
    el.querySelectorAll('.eks-add-btn, [data-action="removeEkstraEntry"]').forEach(btn => btn.classList.add('hidden'));
  }
  function switchAbsenTab(tab, silent) {
    const nextTab = tab === 'catatan' ? 'catatan' : 'sia';
    const curKey = activeAbsenTab === 'catatan' ? 'catatan' : 'absen';
    if (!silent && nextTab !== activeAbsenTab && draftDirty[curKey]) {
      draftConfirmLeave(curKey, 'Pindah tab sebelum menyimpan?').then(ok => {
        if (ok) switchAbsenTab(nextTab, true);
      });
      return;
    }
    activeAbsenTab = nextTab;
    const isSia = activeAbsenTab === 'sia';
    $('#view-abs-sia')?.classList.toggle('hidden', !isSia);
    $('#view-abs-catatan')?.classList.toggle('hidden', isSia);
    $('#abs-tab-sia')?.setAttribute('aria-selected', String(isSia));
    $('#abs-tab-catatan')?.setAttribute('aria-selected', String(!isSia));
    scheduleTabSync();
    if (isSia) loadAbsen();
    else loadCatatanWali();
  }
  function buildKeputusanOptions(kelas) {
    const key = canonicalEkstraClassKey(kelas);
    if (/^7/.test(key)) return ['', 'Naik ke Kelas VIII', 'Tinggal di Kelas VII'];
    if (/^8/.test(key)) return ['', 'Naik ke Kelas IX', 'Tinggal di Kelas VIII'];
    if (/^9/.test(key)) return ['', 'Lulus', 'Tidak Lulus'];
    return ['', 'Naik Kelas', 'Tinggal Kelas', 'Lulus', 'Tidak Lulus'];
  }
  async function loadCatatanWali() {
    const kelas = $('#a-kelas')?.value, semester = $('#a-sem')?.value, tahunAjaran = $('#a-thn')?.value;
    if (!kelas || !semester || !tahunAjaran) return;
    const seq = ++absenSeq;
    try {
      const data = await api('getCatatanWali', { kelas, semester, tahunAjaran });
      if (seq !== absenSeq) return;
      const area = $('#cw-table'); if (!area) return;
      if (!data || !data.length) {
        area.innerHTML = '<div class="empty-state">Belum ada siswa aktif di kelas ini.</div>';
        draftSetBaseline('catatan');
        return;
      }
      const sikapOpts = ['', 'Sangat Baik', 'Baik', 'Cukup', 'Perlu Bimbingan'];
      const makeSel = (cls, opts, val, label, emptyTxt, extraAttr) => {
        const list = (val && opts.indexOf(val) < 0) ? opts.concat([val]) : opts;
        return '<select class="' + cls + '" aria-label="' + esc(label) + '"' + (extraAttr || '') + '>' +
          list.map(o => '<option value="' + esc(o) + '"' + (val === o ? ' selected' : '') + '>' + esc(o || emptyTxt) + '</option>').join('') + '</select>';
      };
      const kepOpts = buildKeputusanOptions(kelas);
      const isGenap = semester === 'Genap';
      const showSikap = isSikapEnabled();
      let html = '<table class="data-table" style="min-width:' + (showSikap ? '880px' : '640px') + '"><thead><tr><th>Nama Siswa</th>'
        + (showSikap ? '<th>Sikap Spiritual</th><th>Sikap Sosial</th>' : '')
        + '<th>Catatan Wali Kelas (maks 500 karakter)</th><th>Keputusan Akhir' + (isGenap ? '' : ' (Genap)') + '</th></tr></thead><tbody>';
      data.forEach(r => {
        const ref = r.refleksi;
        const refParts = ref ? [
          ref.halDikuasai ? 'Dikuasai: ' + ref.halDikuasai : '',
          ref.halPerluDitingkatkan ? 'Perlu tingkatkan: ' + ref.halPerluDitingkatkan : '',
          ref.targetBerikutnya ? 'Target: ' + ref.targetBerikutnya : '',
          ref.pesanSiswa ? 'Pesan: ' + ref.pesanSiswa : ''
        ].filter(Boolean) : [];
        const refHtml = refParts.length
          ? '<div class="mt-1.5 text-xs bg-blue-50 border border-blue-200 rounded p-1.5 text-blue-900 font-normal" style="white-space:normal;max-width:260px"><b>Refleksi Siswa (Portal):</b><br>' + refParts.map(p => esc(p)).join('<br>') + '</div>'
          : '';
        const kepLockAttr = (!isGenap && !r.keputusan) ? ' disabled title="Keputusan kenaikan/kelulusan diisi pada semester Genap"' : '';
        html += '<tr data-cw-nis="' + esc(r.nis) + '"><td class="font-semibold" style="white-space:nowrap">' + esc(r.nama) + '<br><span class="mono text-xs text-gray-400 font-normal">' + esc(r.nis) + '</span>' + refHtml + '</td>'
          + (showSikap ? '<td>' + makeSel('cw-spiritual', sikapOpts, r.spiritual || '', 'Sikap Spiritual — ' + r.nama, '-Pilih-') + '</td>' : '')
          + (showSikap ? '<td>' + makeSel('cw-sosial', sikapOpts, r.sosial || '', 'Sikap Sosial — ' + r.nama, '-Pilih-') + '</td>' : '')
          + '<td><textarea class="input-field cw-catatan" rows="2" maxlength="500" style="min-height:3rem;min-width:14rem" placeholder="Catatan motivasi/perkembangan siswa">' + esc(r.catatan || '') + '</textarea></td>'
          + '<td>' + makeSel('cw-keputusan', kepOpts, r.keputusan || '', 'Keputusan Akhir — ' + r.nama, isGenap ? '-Belum diisi-' : '(Khusus Genap)', kepLockAttr) + '</td></tr>';
      });
      area.innerHTML = html + '</tbody></table>';
      applyReadOnlyContainer('#cw-table', 'p-absen');
      draftSetBaseline('catatan');
      draftOfferRestore('catatan');
    } catch (e) { if (seq !== absenSeq) return; const area = $('#cw-table'); if (area) area.textContent = e.message; }
  }
  async function saveCatatanWali(button) {
    if (isPageReadOnly('p-absen')) return toast('Akun Anda hanya memiliki akses baca pada Absensi & Sikap.', false);
    const semester = $('#a-sem')?.value, tahunAjaran = $('#a-thn')?.value;
    if (!$('#a-kelas')?.value || !semester || !tahunAjaran) return toast('Pilih kelas, semester, dan tahun.', false);
    const includeSikap = isSikapEnabled();
    const rows = $$('#cw-table tr[data-cw-nis]').map(r => {
      const obj = {
        nis: r.dataset.cwNis,
        catatan: r.querySelector('.cw-catatan')?.value || '',
        keputusan: r.querySelector('.cw-keputusan')?.value || ''
      };
      if (includeSikap) {
        obj.spiritual = r.querySelector('.cw-spiritual')?.value || '';
        obj.sosial = r.querySelector('.cw-sosial')?.value || '';
      }
      return obj;
    });
    if (!rows.length) return toast('Muat daftar siswa terlebih dahulu.', false);
    setBusy(button || $('[data-action="saveCatatanWali"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveCatatanWali', { rows, semester, tahunAjaran });
      safeMsg('cw-status', r.saved + ' catatan & keputusan tersimpan.', true);
      WORKBENCH_CACHE = null;
      draftCommitSaved('catatan');
    } catch (e) { safeMsg('cw-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveCatatanWali"]'), false); }
  }
  // ------------------------------------------------------------ Attendance
  async function loadAbsen() {
    const kelas=$('#a-kelas').value,semester=$('#a-sem').value,tahunAjaran=$('#a-thn').value;
    if(!kelas||!semester||!tahunAjaran) return;
    const seq = ++absenSeq;
    try {
      const data=await api('getAbsensiSiswa',{kelas,semester,tahunAjaran});
      if (seq !== absenSeq) return;
      let html='<table class="data-table"><thead><tr><th>Nama Siswa</th><th class="center col-sts">Sakit</th><th class="center">Izin</th><th class="center col-sas">Alpha</th></tr></thead><tbody>';
      data.forEach(r=>html+='<tr data-n="'+esc(r.nis)+'"><td class="font-semibold">'+esc(r.nama)+'</td>'+['sakit','izin','alpha'].map((key,i)=>'<td class="center" style="padding:.4rem .3rem"><input type="number" class="attendance-input '+['s','i','a'][i]+'" value="'+esc(r[key])+'" min="0" step="1" aria-label="'+['Sakit','Izin','Alpha'][i]+' — '+esc(r.nama)+'"></td>').join('')+'</tr>');
      $('#a-table').innerHTML=html+'</tbody></table>';
      applyReadOnlyContainer('#a-table', 'p-absen');
      draftSetBaseline('absen');
      draftOfferRestore('absen');
    } catch(e) { if (seq !== absenSeq) return; $('#a-table').textContent=e.message; }
  }
  async function saveAbsen(button) {
    if (isPageReadOnly('p-absen')) return toast('Akun Anda hanya memiliki akses baca pada Absensi & Sikap.', false);
    const semester=$('#a-sem').value,tahunAjaran=$('#a-thn').value;
    if(!$('#a-kelas').value||!semester||!tahunAjaran) return toast('Pilih kelas, semester, dan tahun.',false);
    const rows=$$('#a-table tr[data-n]').map(r=>({nis:r.dataset.n,sakit:r.querySelector('.s').value,izin:r.querySelector('.i').value,alpha:r.querySelector('.a').value}));
    if(!rows.length) return toast('Muat daftar siswa terlebih dahulu.',false);
    setBusy(button||$('[data-action="saveAbsen"]'),true,'Menyimpan…');
    try { const result=await api('saveAbsensiSiswa',{rows,semester,tahunAjaran}); WORKBENCH_CACHE = null; safeMsg('a-status',result.saved+' data absensi tersimpan.',true); draftCommitSaved('absen'); }
    catch(e) { safeMsg('a-status',e.message,false); }
    finally { setBusy(button||$('[data-action="saveAbsen"]'),false); }
  }

  // ------------------------------------------------------------ Extracurricular
  function canonicalEkstraClassKey(raw) {
    let s = String(raw === undefined || raw === null ? '' : raw).trim().toUpperCase();
    if (!s) return '';
    s = s.replace(/^KELAS\s*/i, '');
    s = s.replace(/\bIX\b/g, '9').replace(/\bVIII\b/g, '8').replace(/\bVII\b/g, '7');
    s = s.replace(/^IX(?=[A-Z0-9\-\s.])/, '9')
      .replace(/^VIII(?=[A-Z0-9\-\s.])/, '8')
      .replace(/^VII(?=[A-Z0-9\-\s.])/, '7');
    return s.replace(/[^A-Z0-9]/g, '');
  }
  function getEkstraMasterEntry(kode) {
    const k = String(kode || '').trim().toUpperCase();
    if (!k) return null;
    const hit = (DATA.ekstrakurikuler || []).find(e => String(e[0] || '').trim().toUpperCase() === k);
    if (!hit) return null;
    return {
      kode: String(hit[0] || '').trim(),
      nama: String(hit[1] || '').trim(),
      deskripsi: hit[2] ? String(hit[2]).trim() : '',
      rules: Array.isArray(hit[3]) ? hit[3] : []
    };
  }
  function getEkstraMasterDesc(kode, kelas) {
    const entry = getEkstraMasterEntry(kode);
    if (!entry) return '';
    const kls = kelas !== undefined ? kelas : ($('#e-kelas')?.value || '');
    const targetKey = canonicalEkstraClassKey(kls);
    if (targetKey && entry.rules.length) {
      for (let i = 0; i < entry.rules.length; i++) {
        const r = entry.rules[i];
        if ((r.kelas || []).some(tok => canonicalEkstraClassKey(tok) === targetKey)) {
          return String(r.deskripsi || '').trim();
        }
      }
    }
    return entry.deskripsi;
  }
  function renderEkstraRuleRow(listEl, rule) {
    if (!listEl) return;
    const row = document.createElement('div');
    row.className = 'eks-rule-row grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg border border-gray-200 dark:border-gray-700';
    const clsInp = document.createElement('input');
    clsInp.type = 'text';
    clsInp.className = 'input-field sm:col-span-4 eks-rule-kelas';
    clsInp.placeholder = 'Kelas: 7A, 7B, 7C, 7D';
    clsInp.setAttribute('aria-label', 'Daftar kelas untuk aturan deskripsi');
    clsInp.value = rule && Array.isArray(rule.kelas) ? rule.kelas.join(', ') : (rule && rule.kelas ? String(rule.kelas) : '');
    const descInp = document.createElement('input');
    descInp.type = 'text';
    descInp.className = 'input-field sm:col-span-7 eks-rule-desc';
    descInp.maxLength = 300;
    descInp.placeholder = 'Deskripsi khusus untuk kelas tersebut (maks 300 karakter)';
    descInp.setAttribute('aria-label', 'Deskripsi khusus kelas');
    descInp.value = rule && rule.deskripsi ? String(rule.deskripsi) : '';
    const delBtn = makeIconBtn({
      className: 'btn-secondary btn-icon-only btn-icon-danger sm:col-span-1 justify-self-end',
      icon: 'fa-trash-alt',
      title: 'Hapus aturan kelas',
      ariaLabel: 'Hapus aturan kelas',
      action: 'removeEkstraRuleRow'
    });
    row.append(clsInp, descInp, delBtn);
    listEl.appendChild(row);
  }
  function renderEkstraRulesList(containerId, rules) {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.replaceChildren();
    (Array.isArray(rules) ? rules : []).forEach(r => renderEkstraRuleRow(box, r));
  }
  function collectEkstraRules(containerId) {
    const box = document.getElementById(containerId);
    if (!box) return [];
    const rules = [];
    box.querySelectorAll('.eks-rule-row').forEach(row => {
      const kelasRaw = (row.querySelector('.eks-rule-kelas')?.value || '').trim();
      const deskripsi = (row.querySelector('.eks-rule-desc')?.value || '').trim();
      if (!kelasRaw && !deskripsi) return;
      const kelas = kelasRaw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
      rules.push({ kelas, deskripsi });
    });
    return rules;
  }
  function addEkstraAdminRule() { renderEkstraRuleRow($('#ea-rules-list'), null); }
  function addEkstraMasterRule() { renderEkstraRuleRow($('#ex-rules-list'), null); }
  function removeEkstraRuleRow(button) { button?.closest('.eks-rule-row')?.remove(); }
  function buildEkstraDescCell(deskripsi, rules) {
    const td = document.createElement('td');
    const ruleList = Array.isArray(rules) ? rules : [];
    if (!deskripsi && !ruleList.length) {
      td.className = 'text-xs text-gray-400 italic';
      td.textContent = '-';
      return td;
    }
    td.className = 'text-xs space-y-1';
    if (ruleList.length) {
      if (deskripsi) {
        const defLine = document.createElement('div');
        defLine.className = 'text-gray-600';
        const lbl = document.createElement('span');
        lbl.className = 'inline-block px-1.5 py-0.5 mr-1.5 rounded bg-gray-100 dark:bg-gray-800 font-semibold';
        lbl.textContent = 'Default';
        defLine.append(lbl, document.createTextNode(deskripsi));
        td.appendChild(defLine);
      }
      ruleList.forEach(r => {
        const line = document.createElement('div');
        const badge = document.createElement('span');
        badge.className = 'inline-block px-1.5 py-0.5 mr-1.5 rounded bg-gray-100 dark:bg-gray-800 font-semibold';
        badge.textContent = (r.kelas || []).join(', ');
        line.append(badge, document.createTextNode(r.deskripsi || '-'));
        td.appendChild(line);
      });
    } else {
      td.textContent = deskripsi || '-';
    }
    return td;
  }
  function renderEkstraAdminTable() {
    const body = $('#ea-table-body'); if (!body) return;
    body.replaceChildren();
    const list = (DATA.ekstrakurikuler || []).map(e => ({
      kode: String(e[0] || ''),
      nama: String(e[1] || ''),
      deskripsi: String(e[2] || ''),
      rules: Array.isArray(e[3]) ? e[3] : []
    }));
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 4; td.className = 'empty-state'; td.textContent = 'Belum ada jenis ekstrakurikuler.';
      tr.appendChild(td); body.appendChild(tr); return;
    }
    list.forEach(ex => {
      const tr = document.createElement('tr');
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      tr.append(
        cell(ex.kode, 'font-semibold mono'),
        cell(ex.nama, 'font-semibold'),
        buildEkstraDescCell(ex.deskripsi, ex.rules)
      );
      const act = document.createElement('td'); act.className = 'center';
      const wrap = document.createElement('div'); wrap.className = 'flex items-center justify-center gap-1.5';
      const ed = makeIconBtn({ icon: 'fa-pen', title: 'Ubah ' + ex.nama, ariaLabel: 'Ubah ekstrakurikuler ' + ex.nama, action: 'editEkstraMasterAdmin', dataset: { kode: ex.kode, nama: ex.nama, deskripsi: ex.deskripsi } });
      const del = makeIconBtn({ className: 'btn-secondary btn-icon-only btn-icon-danger', icon: 'fa-trash-alt', title: 'Hapus ' + ex.nama, ariaLabel: 'Hapus ekstrakurikuler ' + ex.nama, action: 'deleteEkstraMasterAdmin', dataset: { kode: ex.kode } });
      wrap.append(ed, del); act.appendChild(wrap); tr.appendChild(act);
      body.appendChild(tr);
    });
  }
  function editEkstraMasterAdmin(button) {
    const { kode, nama, deskripsi } = button?.dataset || {};
    const entry = getEkstraMasterEntry(kode);
    if ($('#ea-kode')) { $('#ea-kode').value = kode || ''; $('#ea-kode').dataset.origin = kode || ''; }
    if ($('#ea-nama')) $('#ea-nama').value = nama || (entry && entry.nama) || '';
    if ($('#ea-deskripsi')) $('#ea-deskripsi').value = deskripsi || (entry && entry.deskripsi) || '';
    renderEkstraRulesList('ea-rules-list', (entry && entry.rules) || []);
    $('#ea-nama')?.focus();
  }
  function resetEkstraAdminForm() {
    if ($('#ea-kode')) { $('#ea-kode').value = ''; delete $('#ea-kode').dataset.origin; }
    if ($('#ea-nama')) $('#ea-nama').value = '';
    if ($('#ea-deskripsi')) $('#ea-deskripsi').value = '';
    renderEkstraRulesList('ea-rules-list', []);
  }
  function validateEkstraRulesClient(rules) {
    for (let i = 0; i < rules.length; i++) {
      const r = rules[i];
      if (!r.kelas || !r.kelas.length) return 'Aturan kelas ke-' + (i + 1) + ' belum mengisi daftar kelas.';
      if (!r.deskripsi) return 'Deskripsi aturan kelas ke-' + (i + 1) + ' tidak boleh kosong.';
      if (r.deskripsi.length > 300) return 'Deskripsi aturan kelas ke-' + (i + 1) + ' maksimal 300 karakter.';
    }
    return '';
  }
  async function saveEkstraMasterAdmin(button) {
    const kode = $('#ea-kode')?.value.trim() || '';
    const nama = $('#ea-nama')?.value.trim() || '';
    const deskripsi = $('#ea-deskripsi')?.value.trim() || '';
    const originalKode = $('#ea-kode')?.dataset?.origin || '';
    const rules = collectEkstraRules('ea-rules-list');
    if (!kode || !nama) return safeMsg('ea-master-status', 'Isi kode dan nama ekstrakurikuler.', false);
    const ruleErr = validateEkstraRulesClient(rules);
    if (ruleErr) return safeMsg('ea-master-status', ruleErr, false);
    setBusy(button || $('[data-action="saveEkstraMasterAdmin"]'), true, 'Menyimpan…');
    try {
      await api('saveEkstrakurikuler', { kode, nama, deskripsi, rules, originalKode });
      safeMsg('ea-master-status', 'Ekstrakurikuler ' + kode + ' beserta deskripsinya tersimpan.', true);
      resetEkstraAdminForm();
      await refreshInitialData();
      renderEkstraAdminTable();
      if ($('#e-kelas')?.value) await loadEkstra();
    } catch (e) { safeMsg('ea-master-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveEkstraMasterAdmin"]'), false); }
  }
  async function seedOfficialEkstraRules(button) {
    if (!await confirmBar('Terapkan 8 deskripsi standar sekolah beserta pembagian kelas untuk Pramuka, Robotik, dan Taekwondo?', 'Terapkan Standar 8 Ekstra')) return;
    setBusy(button, true, 'Menerapkan…');
    try {
      const res = await api('seedOfficialEkstraRules', {});
      const msg = 'Standar 8 ekstrakurikuler diterapkan (' + (res.updated || 0) + ' diperbarui, ' + (res.inserted || 0) + ' baru).';
      safeMsg('ea-master-status', msg, true);
      safeMsg('ex-master-status', msg, true);
      resetEkstraAdminForm();
      resetEkstraForm();
      await Promise.all([refreshInitialData(), ADMIN_CACHE ? loadAccounts() : Promise.resolve()]);
      renderEkstraAdminTable();
      if ($('#e-kelas')?.value) await loadEkstra();
    } catch (e) {
      safeMsg('ea-master-status', e.message, false);
      safeMsg('ex-master-status', e.message, false);
    } finally { setBusy(button, false); }
  }
  async function deleteEkstraMasterAdmin(button) {
    const kode = button?.dataset?.kode || '';
    if (!kode) return;
    if (!await confirmBar('Hapus jenis ekstrakurikuler ' + kode + '?', 'Hapus Ekstra')) return;
    setBusy(button, true, 'Menghapus…');
    try {
      await api('deleteEkstrakurikuler', { kode });
      if ($('#ea-kode')?.dataset?.origin === kode) resetEkstraAdminForm();
      safeMsg('ea-master-status', 'Ekstrakurikuler ' + kode + ' dihapus.', true);
      await refreshInitialData();
      renderEkstraAdminTable();
      if ($('#e-kelas')?.value) await loadEkstra();
    } catch (e) { safeMsg('ea-master-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function buildEkstraEntryHtml(item, kelas) {
    const opts = (DATA.ekstrakurikuler || []).map(e => '<option value="' + esc(e[0]) + '">' + esc(e[1]) + '</option>').join('');
    const vOpts = '<option value="">-</option><option>A</option><option>B</option><option>C</option>';
    const descVal = (item && item.kodeEkstra ? getEkstraMasterDesc(item.kodeEkstra, kelas) : '') || (item && item.deskripsi ? item.deskripsi : '');
    return '<div class="eks-entry">'
      + '<select class="input-field e-kode" aria-label="Pilih ekstrakurikuler"><option value="">-Pilih Ekstra-</option>' + opts + '</select>'
      + '<select class="input-field e-val" aria-label="Nilai ekstrakurikuler">' + vOpts + '</select>'
      + '<div class="eks-desc-preview">' + esc(descVal || '-') + '</div>'
      + '<button type="button" data-action="removeEkstraEntry" class="btn-secondary btn-icon-only btn-icon-danger ro-hide" title="Hapus baris" aria-label="Hapus baris ekstrakurikuler"><i class="fas fa-trash-alt" aria-hidden="true"></i></button>'
      + '</div>';
  }
  function addEkstraEntry(button) {
    if (isPageReadOnly('p-ekstra')) return;
    const row = button && button.closest('tr[data-n]');
    const list = row && row.querySelector('.eks-list');
    if (!list) return;
    const holder = document.createElement('div');
    holder.innerHTML = buildEkstraEntryHtml(null);
    if (holder.firstElementChild) {
      holder.firstElementChild.classList.add('is-new');
      list.appendChild(holder.firstElementChild);
      draftTouch('ekstra');
    }
  }
  function removeEkstraEntry(button) {
    if (isPageReadOnly('p-ekstra')) return;
    const entry = button && button.closest('.eks-entry');
    const list = entry && entry.parentElement;
    if (!entry || !list) return;
    if (list.querySelectorAll('.eks-entry').length > 1) {
      entry.remove();
      draftTouch('ekstra');
      return;
    }
    const sel = entry.querySelector('.e-kode'), val = entry.querySelector('.e-val'), prev = entry.querySelector('.eks-desc-preview');
    if (sel) sel.value = '';
    if (val) val.value = '';
    if (prev) prev.textContent = '-';
    draftTouch('ekstra');
  }
  let EKSTRA_STS_BY_NIS = {};
  let EKSTRA_LAST_PHASE = 'sts';
  function populateEkstraRowEntries(rowEl, items, kelas) {
    if (!rowEl) return;
    const listWrap = rowEl.querySelector('.eks-list');
    if (!listWrap) return;
    const kls = kelas !== undefined ? kelas : ($('#e-kelas')?.value || '');
    const src = (items && items.length) ? items : [null];
    listWrap.innerHTML = src.map(it => buildEkstraEntryHtml(it, kls)).join('');
    const entries = listWrap.querySelectorAll('.eks-entry');
    src.forEach((it, i) => {
      if (!it || !entries[i]) return;
      const eSel = entries[i].querySelector('.e-kode'), vSel = entries[i].querySelector('.e-val'), prevEl = entries[i].querySelector('.eks-desc-preview');
      if (eSel && it.kodeEkstra) {
        eSel.value = it.kodeEkstra;
        if (eSel.value !== it.kodeEkstra) {
          const opt = document.createElement('option');
          opt.value = it.kodeEkstra;
          opt.textContent = it.kodeEkstra + ' (arsip master)';
          eSel.appendChild(opt);
          eSel.value = it.kodeEkstra;
        }
      }
      if (vSel) vSel.value = it.nilai || '';
      if (prevEl) prevEl.textContent = getEkstraMasterDesc(it.kodeEkstra, kls) || it.deskripsi || '-';
    });
  }
  function formatEkstraStsRefText(stsItems) {
    if (!stsItems || !stsItems.length) return '';
    return 'STS: ' + stsItems.map(it => {
      const m = (DATA.ekstrakurikuler || []).find(e => String(e[0]).toUpperCase() === String(it.kodeEkstra).toUpperCase());
      return (m ? m[1] : it.kodeEkstra) + ' (' + (it.nilai || '-') + ')';
    }).join(', ');
  }
  function updateEkstraModeBanner(phase, hasSavedSas, hasAnySts) {
    const copyBtn = $('#e-copy-sts-btn');
    const isSas = phase === 'sas';
    if (copyBtn) copyBtn.classList.toggle('hidden', !isSas || !hasAnySts || isPageReadOnly('p-ekstra'));
  }
  async function copyEkstraStsToSas() {
    if (isPageReadOnly('p-ekstra')) return toast('Hanya Wali Kelas yang dapat mengisi nilai Ekstrakurikuler siswa.', false);
    const rows = $$('#e-table tr[data-n]');
    if (!rows.length) return toast('Muat data siswa terlebih dahulu.', false);
    const hasSts = Object.values(EKSTRA_STS_BY_NIS).some(list => list && list.length);
    if (!hasSts) return toast('Belum ada data ekstrakurikuler STS pada kelas ini.', false);
    if (!await confirmBar('Salin ulang seluruh pilihan & nilai ekstrakurikuler STS ke formulir SAS saat ini?', 'Salin dari STS')) return;
    rows.forEach(tr => populateEkstraRowEntries(tr, EKSTRA_STS_BY_NIS[tr.dataset.n] || []));
    applyReadOnlyContainer('#e-table', 'p-ekstra');
    draftTouch('ekstra');
    safeMsg('e-status', 'Data ekstrakurikuler STS disalin ke formulir SAS. Periksa lalu klik Simpan Ekstra.', true);
  }
  async function loadEkstra() {
    const admBox = $('#e-admin-master-box');
    if (admBox) {
      const canManageMaster = !!(USER && (USER.role === 'Admin' || USER.role === 'Waka Kesiswaan'));
      admBox.classList.toggle('hidden', !canManageMaster);
      if (canManageMaster) renderEkstraAdminTable();
    }
    const kelas = $('#e-kelas').value, semester = $('#e-sem').value, tahunAjaran = $('#e-thn').value;
    if (!kelas) return;
    const seq = ++ekstraSeq;
    const phase = getActiveAssessmentPhase();
    EKSTRA_LAST_PHASE = phase;
    try {
      const [data, saved] = await Promise.all([
        api('getSiswaByKelas', { kelas }),
        (semester && tahunAjaran) ? api('getNilaiEkstra', { kelas, semester, tahunAjaran, jenisPhase: phase.toUpperCase() }) : Promise.resolve([])
      ]);
      if (seq !== ekstraSeq) return;
      const byNis = {};
      EKSTRA_STS_BY_NIS = {};
      let hasSavedTarget = false;
      let hasAnySts = false;
      (saved || []).forEach(x => {
        byNis[x.nis] = x.items || [];
        EKSTRA_STS_BY_NIS[x.nis] = x.stsItems || [];
        if ((x.items || []).length) hasSavedTarget = true;
        if ((x.stsItems || []).length) hasAnySts = true;
      });
      const autoPrefillFromSts = phase === 'sas' && !hasSavedTarget && hasAnySts && !isPageReadOnly('p-ekstra');
      updateEkstraModeBanner(phase, hasSavedTarget, hasAnySts);
      let html = '<table class="data-table" style="min-width:740px"><thead><tr><th class="sticky sticky-end" style="width:190px;min-width:165px">Nama Siswa</th><th>Kegiatan Ekstrakurikuler, Nilai &amp; Deskripsi Standar (' + (phase === 'sas' ? 'SAS' : 'STS') + ')</th></tr></thead><tbody>';
      data.forEach(r => {
        const savedItems = byNis[r.nis] || [];
        const stsItems = EKSTRA_STS_BY_NIS[r.nis] || [];
        const items = savedItems.length ? savedItems : (autoPrefillFromSts && stsItems.length ? stsItems : [null]);
        r.__items = items;
        const stsRef = phase === 'sas' ? formatEkstraStsRefText(stsItems) : '';
        html += '<tr data-n="' + esc(r.nis) + '"><td class="font-semibold sticky sticky-end" style="vertical-align:top;max-width:210px">' + esc(r.nama)
             + '<div class="mono text-xs text-gray-500">' + esc(r.nis) + '</div>'
             + (stsRef ? '<div class="text-xs text-gray-500 font-normal mt-1" style="white-space:normal">' + esc(stsRef) + '</div>' : '') + '</td>'
             + '<td><div class="eks-list">' + items.map(it => buildEkstraEntryHtml(it, kelas)).join('') + '</div>'
             + '<button type="button" data-action="addEkstraEntry" class="btn-secondary eks-add-btn ro-hide"><i class="fas fa-plus mr-1" aria-hidden="true"></i> Tambah Ekstra</button></td></tr>';
      });
      $('#e-table').innerHTML = html + '</tbody></table>';
      if (autoPrefillFromSts) {
        $$('#e-table tr[data-n]').forEach(row => populateEkstraRowEntries(row, [null], kelas));
        applyReadOnlyContainer('#e-table', 'p-ekstra');
        draftSetBaseline('ekstra');
        $$('#e-table tr[data-n]').forEach((row, idx) => populateEkstraRowEntries(row, data[idx].__items || [], kelas));
        applyReadOnlyContainer('#e-table', 'p-ekstra');
        safeMsg('e-status', 'Draf awal diisi dari STS (' + data.length + ' siswa) — klik Simpan Ekstra untuk menyimpan nilai SAS.', true);
        if (!isPageReadOnly('p-ekstra')) draftTouch('ekstra');
      } else {
        $$('#e-table tr[data-n]').forEach((row, idx) => populateEkstraRowEntries(row, data[idx].__items || [], kelas));
        applyReadOnlyContainer('#e-table', 'p-ekstra');
        safeMsg('e-status', data.length + ' siswa dimuat (' + phase.toUpperCase() + ').', true);
        draftSetBaseline('ekstra');
      }
      draftOfferRestore('ekstra');
    } catch (e) { if (seq === ekstraSeq) safeMsg('e-status', e.message, false); }
  }
  async function saveEkstra(button) {
    if (isPageReadOnly('p-ekstra')) return toast('Hanya Wali Kelas yang dapat mengisi nilai Ekstrakurikuler siswa.', false);
    const kelas = $('#e-kelas').value, semester = $('#e-sem').value, tahunAjaran = $('#e-thn').value;
    if (!kelas || !semester || !tahunAjaran) return toast('Pilih kelas, semester, dan tahun.', false);
    const phase = getActiveAssessmentPhase();
    const rows = [], replaceForNisList = [], errs = [];
    $$('#e-table tr[data-n]').forEach(r => {
      const nis = r.dataset.n;
      const nama = r.querySelector('td')?.childNodes[0]?.textContent || nis;
      replaceForNisList.push(nis);
      const seenKode = new Set();
      r.querySelectorAll('.eks-entry').forEach((entry, idx) => {
        const kode = entry.querySelector('.e-kode')?.value || '';
        const nilai = entry.querySelector('.e-val')?.value || '';
        const deskripsi = getEkstraMasterDesc(kode, kelas);
        if (!kode && !nilai) return;
        if (!kode || !nilai) {
          errs.push(nama + ': lengkapi pilihan ekstra & nilai pada baris ke-' + (idx + 1) + '.');
          return;
        }
        if (seenKode.has(kode)) {
          errs.push(nama + ': ekstrakurikuler tidak boleh ganda.');
          return;
        }
        seenKode.add(kode);
        rows.push({ nis, kodeEkstra: kode, nilai, deskripsi });
      });
    });
    if (!replaceForNisList.length) return toast('Belum ada siswa untuk disimpan.', false);
    if (errs.length) return safeMsg('e-status', errs[0], false);
    setBusy(button || $('[data-action="saveEkstra"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveNilaiEkstra', { rows, semester, tahunAjaran, replaceForNisList, jenisPhase: phase.toUpperCase() });
      const savedPhase = r.phase || phase.toUpperCase();
      updateEkstraModeBanner(phase, savedPhase === 'SAS', Object.values(EKSTRA_STS_BY_NIS).some(list => list && list.length));
      safeMsg('e-status', r.saved + ' nilai ekstrakurikuler ' + savedPhase + ' tersimpan' + (r.deleted ? (', ' + r.deleted + ' entri lama dihapus.') : '.'), true);
      WORKBENCH_CACHE = null;
      draftCommitSaved('ekstra');
    } catch (e) { safeMsg('e-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveEkstra"]'), false); }
  }

  // -------------------- V2: Capaian Tahfidz Santri (Otomatis muncul di Deskripsi BTQ)
  function formatTahfidzSentenceClient(jumlahHafalan, sudahTertashih) {
    const h = String(jumlahHafalan || '').trim();
    const t = String(sudahTertashih || '').trim();
    const parts = [];
    if (h) parts.push('mempunyai hafalan ' + h);
    if (t) parts.push('sudah tertashih ' + t);
    const out = parts.join(' dan ');
    return out ? ', ' + out : '';
  }
  function updateTahfidzSummary() {
    const sum = $('#th-summary'); if (!sum) return;
    const rows = $$('#th-table tr[data-th-nis]');
    const filled = rows.filter(tr => {
      const h = (tr.querySelector('.th-hafalan')?.value || '').trim();
      const t = (tr.querySelector('.th-tashih')?.value || '').trim();
      return !!(h || t);
    }).length;
    sum.textContent = filled + ' / ' + rows.length + ' terisi';
    sum.className = 'badge ' + (rows.length && filled === rows.length ? 'badge-ok' : filled > 0 ? 'badge-warn' : 'badge-neutral');
  }
  function updateTahfidzRowPreview(row) {
    if (!row) return;
    const h = (row.querySelector('.th-hafalan')?.value || '').trim();
    const t = (row.querySelector('.th-tashih')?.value || '').trim();
    const prev = row.querySelector('.th-preview');
    const s = formatTahfidzSentenceClient(h, t);
    if (prev) {
      prev.innerHTML = s
        ? '<span><span class="text-gray-400">…</span>' + esc(s) + '</span>'
        : '<span class="italic text-gray-400">Belum ada isian hafalan</span>';
    }
    updateTahfidzSummary();
  }
  function renderTahfidzTable(data) {
    const area = $('#th-table'); if (!area) return;
    const items = (data && data.items) || [];
    if (!items.length) {
      area.innerHTML = '<div class="empty-state">Belum ada siswa aktif pada kelas ini.</div>';
      updateTahfidzSummary();
      return;
    }
    let html = '<table class="data-table" style="min-width:720px"><thead><tr>'
      + '<th style="width:42px">No</th><th style="width:92px">NIS</th><th style="width:190px">Nama Siswa</th>'
      + '<th style="width:185px">Jumlah Hafalan</th><th style="width:165px">Sudah Tertashih</th>'
      + '<th>Pratinjau Kalimat di Rapor BTQ</th>'
      + '</tr></thead><tbody>';
    items.forEach((it, idx) => {
      const sent = formatTahfidzSentenceClient(it.jumlahHafalan, it.sudahTertashih);
      html += '<tr data-th-nis="' + esc(it.nis) + '">'
        + '<td>' + (idx + 1) + '</td>'
        + '<td class="mono text-xs">' + esc(it.nis) + '</td>'
        + '<td class="font-semibold" style="white-space:nowrap">' + esc(it.nama) + '</td>'
        + '<td><input type="text" class="input-field th-hafalan" maxlength="120" value="' + esc(it.jumlahHafalan || '') + '" placeholder="cth: 1 Juz dan 4 halaman"></td>'
        + '<td><input type="text" class="input-field th-tashih" maxlength="120" value="' + esc(it.sudahTertashih || '') + '" placeholder="cth: 1 Juz"></td>'
        + '<td class="text-xs leading-relaxed th-preview">'
        + (sent ? '<span><span class="text-gray-400">…</span>' + esc(sent) + '</span>' : '<span class="italic text-gray-400">Belum ada isian hafalan</span>')
        + '</td>'
        + '</tr>';
    });
    area.innerHTML = html + '</tbody></table>';
    applyReadOnlyContainer('#th-table', 'p-tahfidz');
    updateTahfidzSummary();
    draftSetBaseline('tahfidz');
    draftOfferRestore('tahfidz');
  }
  async function loadTahfidz(opts) {
    const kelas = $('#th-kelas')?.value || '', semester = $('#th-sem')?.value || '', tahunAjaran = $('#th-thn')?.value || '';
    const area = $('#th-table'), sum = $('#th-summary');
    if (!kelas || !semester || !tahunAjaran) {
      TAHFIDZ_CACHE = null;
      if (area) area.innerHTML = '<div class="empty-state">Pilih kelas dan periode aktif terlebih dahulu.</div>';
      if (sum) { sum.textContent = '0 / 0 terisi'; sum.className = 'badge badge-neutral'; }
      draftSetBaseline('tahfidz');
      return;
    }
    const seq = ++tahfidzSeq;
    if (area && !(opts && opts.keepStatus)) area.innerHTML = buildSkeletonHtml('rows', 5);
    try {
      const data = await api('getTahfidzData', { kelas, semester, tahunAjaran });
      if (seq !== tahfidzSeq) return;
      TAHFIDZ_CACHE = data;
      renderTahfidzTable(data);
      if (!(opts && opts.keepStatus)) safeMsg('th-status', (data.items || []).length + ' siswa kelas ' + kelas + ' dimuat.', true);
    } catch (e) {
      if (seq !== tahfidzSeq) return;
      if (area) area.innerHTML = '<div class="empty-state bad">' + esc(e.message) + '</div>';
      safeMsg('th-status', e.message, false);
    }
  }
  async function saveTahfidz(button) {
    if (isPageReadOnly('p-tahfidz')) return toast('Hanya Wali Kelas yang dapat mengisi Capaian Tahfidz.', false);
    const semester = $('#th-sem')?.value || '', tahunAjaran = $('#th-thn')?.value || '';
    if (!$('#th-kelas')?.value || !semester || !tahunAjaran) return toast('Pilih kelas dan pastikan periode aktif ditetapkan.', false);
    const rows = $$('#th-table tr[data-th-nis]').map(tr => ({
      nis: tr.dataset.thNis,
      jumlahHafalan: (tr.querySelector('.th-hafalan')?.value || '').trim(),
      sudahTertashih: (tr.querySelector('.th-tashih')?.value || '').trim()
    }));
    if (!rows.length) return toast('Belum ada siswa pada kelas ini.', false);
    setBusy(button || $('[data-action="saveTahfidz"]'), true, 'Menyimpan…');
    try {
      const res = await api('saveTahfidzData', { rows, semester, tahunAjaran });
      safeMsg('th-status', (res.saved ?? rows.length) + ' data tahfidz tersimpan dan otomatis disinkronkan ke rapor BTQ.', true);
      WORKBENCH_CACHE = null;
      draftCommitSaved('tahfidz');
      await loadTahfidz({ keepStatus: true });
    } catch (e) { safeMsg('th-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveTahfidz"]'), false); }
  }
  async function downloadTahfidzTemplate(button) {
    const kelas = $('#th-kelas')?.value || '', semester = $('#th-sem')?.value || '', tahunAjaran = $('#th-thn')?.value || '';
    if (!kelas || !semester || !tahunAjaran) return toast('Pilih kelas terlebih dahulu.', false);
    setBusy(button || $('[data-action="downloadTahfidzTemplate"]'), true, 'Menyiapkan…');
    try {
      const data = TAHFIDZ_CACHE && TAHFIDZ_CACHE.kelas === kelas
        && TAHFIDZ_CACHE.semester === semester && TAHFIDZ_CACHE.tahunAjaran === tahunAjaran
        ? TAHFIDZ_CACHE
        : await api('getTahfidzData', { kelas, semester, tahunAjaran });
      const items = (data && data.items) || [];
      if (!items.length) return toast('Belum ada siswa pada kelas ' + kelas + '.', false);
      const aoa = [
        ['NIS', 'Nama', 'Jumlah Hafalan', 'Sudah Tertashih'],
        ...items.map(it => [String(it.nis), it.nama, it.jumlahHafalan || '', it.sudahTertashih || ''])
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), ('Tahfidz ' + kelas).slice(0, 31));
      const file = 'template-tahfidz-' + kelas.replace(/\s+/g, '-') + '.xlsx';
      XLSX.writeFile(wb, file);
      safeMsg('th-status', 'Template ' + file + ' terunduh (' + items.length + ' siswa).', true);
    } catch (e) { toast(e.message, false); }
    finally { setBusy(button || $('[data-action="downloadTahfidzTemplate"]'), false); }
  }
  async function uploadTahfidzExcel(button) {
    if (isPageReadOnly('p-tahfidz')) return toast('Hanya Wali Kelas yang dapat mengisi Capaian Tahfidz.', false);
    const kelas = $('#th-kelas')?.value || '', semester = $('#th-sem')?.value || '', tahunAjaran = $('#th-thn')?.value || '';
    if (!kelas || !semester || !tahunAjaran) return toast('Pilih kelas dan periode aktif terlebih dahulu.', false);
    const file = $('#th-excel-file')?.files[0];
    if (!file) return toast('Pilih file Excel tahfidz terlebih dahulu.', false);
    if (file.size > 5 * 1024 * 1024) return toast('Ukuran file maksimal 5 MB.', false);
    setBusy(button || $('[data-action="uploadTahfidzExcel"]'), true, 'Membaca Excel…');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      if (!wb.SheetNames.length) throw new Error('File Excel tidak memiliki worksheet.');
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
      if (rawRows.length < 2) throw new Error('Tidak ditemukan baris data setelah header.');
      const siswa = await api('getSiswaByKelas', { kelas });
      const validNis = new Set((siswa || []).map(s => String(s.nis)));
      const hdr = (rawRows[0] || []).map(h => String(h || '').trim().toLowerCase());
      const nisCol = Math.max(0, hdr.findIndex(h => /^nis$/.test(h)));
      const hafIdx = hdr.findIndex(h => /hafalan/.test(h));
      const tashIdx = hdr.findIndex(h => /tashih/.test(h));
      const hCol = hafIdx >= 0 ? hafIdx : 2;
      const tCol = tashIdx >= 0 ? tashIdx : 3;
      const parsed = [], problems = [];
      rawRows.slice(1).forEach((r, idx) => {
        const nis = String(r[nisCol] ?? '').trim();
        if (!nis) return;
        if (!validNis.has(nis)) { problems.push('Baris ' + (idx + 2) + ': NIS ' + nis + ' tidak ada di kelas ' + kelas); return; }
        const jumlahHafalan = String(r[hCol] ?? '').trim();
        const sudahTertashih = String(r[tCol] ?? '').trim();
        if (jumlahHafalan.length > 120 || sudahTertashih.length > 120) {
          problems.push('Baris ' + (idx + 2) + ': Teks hafalan/tashih melebihi 120 karakter.');
          return;
        }
        parsed.push({ nis, jumlahHafalan, sudahTertashih });
      });
      if (!parsed.length) throw new Error(problems[0] || 'Tidak ada baris tahfidz valid pada file Excel.');
      const msg = (problems.length ? problems.length + ' baris dilewati. ' : '')
        + 'Simpan ' + parsed.length + ' data capaian tahfidz kelas ' + kelas + '?';
      setBusy(button || $('[data-action="uploadTahfidzExcel"]'), false);
      if (!await confirmBar(msg, 'Simpan Tahfidz')) return;
      setBusy(button || $('[data-action="uploadTahfidzExcel"]'), true, 'Menyimpan…');
      const res = await api('saveTahfidzData', { rows: parsed, semester, tahunAjaran });
      const skipMsg = problems.length ? ' (' + problems.length + ' baris bermasalah dilewati).' : '';
      safeMsg('th-status', (res.saved ?? parsed.length) + ' data tahfidz dari Excel tersimpan.' + skipMsg, true);
      WORKBENCH_CACHE = null;
      draftCommitSaved('tahfidz');
      if ($('#th-excel-file')) $('#th-excel-file').value = '';
      await loadTahfidz({ keepStatus: true });
    } catch (e) { safeMsg('th-status', e.message, false); }
    finally { setBusy(button || $('[data-action="uploadTahfidzExcel"]'), false); }
  }

  // -------------------- Fase 3: Kokurikuler & 8 Dimensi Profil Lulusan (Wali Kelas)
  const DIMENSI_PROFIL_DEFAULT = [
    { kode: 'keimanan', nama: 'Keimanan dan Ketakwaan terhadap Tuhan YME', singkat: 'Keimanan & Ketakwaan', aspek: 'keimanan dan ketakwaan kepada Tuhan YME' },
    { kode: 'kewargaan', nama: 'Kewargaan', singkat: 'Kewargaan', aspek: 'kewargaan' },
    { kode: 'penalaran', nama: 'Penalaran Kritis', singkat: 'Penalaran Kritis', aspek: 'penalaran kritis' },
    { kode: 'kreativitas', nama: 'Kreativitas', singkat: 'Kreativitas', aspek: 'kreativitas' },
    { kode: 'kolaborasi', nama: 'Kolaborasi', singkat: 'Kolaborasi', aspek: 'kolaborasi' },
    { kode: 'kemandirian', nama: 'Kemandirian', singkat: 'Kemandirian', aspek: 'kemandirian' },
    { kode: 'kesehatan', nama: 'Kesehatan', singkat: 'Kesehatan', aspek: 'kesehatan' },
    { kode: 'komunikasi', nama: 'Komunikasi', singkat: 'Komunikasi', aspek: 'komunikasi' }
  ];
  const KOKURIKULER_SCALE_PROFILES_CLIENT = {
    KEMENDIKDASMEN: [
      { kode: 'L1', nama: 'Mulai Berkembang' },
      { kode: 'L2', nama: 'Berkembang' },
      { kode: 'L3', nama: 'Cakap (Standar SMP)' },
      { kode: 'L4', nama: 'Mahir' }
    ],
    PREDIKAT: [
      { kode: 'L1', nama: 'Belum Berkembang' },
      { kode: 'L2', nama: 'Mulai Berkembang' },
      { kode: 'L3', nama: 'Berkembang Sesuai Harapan' },
      { kode: 'L4', nama: 'Sudah Berkembang' }
    ]
  };
  const KOKURIKULER_SCALES = KOKURIKULER_SCALE_PROFILES_CLIENT.PREDIKAT.map(s => s.nama);
  const KOKURIKULER_FOCUSED_DIM_ORDER = {
    'santri integrity program': ['keimanan', 'kemandirian', 'kesehatan', 'kewargaan'],
    'speak up: show your voice': ['komunikasi', 'kreativitas', 'kolaborasi', 'penalaran']
  };
  function kokurikulerOrderDimsClient(judul, dims) {
    const arr = Array.isArray(dims) ? dims.slice() : [];
    const order = KOKURIKULER_FOCUSED_DIM_ORDER[String(judul || '').trim().toLowerCase()];
    if (!order || arr.length <= 1) return arr;
    const rank = {};
    order.forEach((d, idx) => { rank[d] = idx; });
    return arr.slice().sort((a, b) => {
      const ra = Object.prototype.hasOwnProperty.call(rank, a) ? rank[a] : 999;
      const rb = Object.prototype.hasOwnProperty.call(rank, b) ? rank[b] : 999;
      return ra - rb;
    });
  }
  // 4 tahap capaian disimpan sebagai kode level L1..L4, bukan nama. Dengan
  // begitu Admin bisa mengganti profil penamaan (Kemendikdasmen ↔ Predikat)
  // di Pengaturan tanpa mengubah arti nilai yang sudah tersimpan.
  const KOKURIKULER_LEVELS = ['L1', 'L2', 'L3', 'L4'];
  const KOKURIKULER_NARASI_DEFAULT = {
    L4: {
      narasi: 'menunjukkan penguasaan dan keteladanan yang sangat baik pada aspek {{aspek}} melalui pembiasaan yang konsisten serta mampu menjadi teladan bagi teman sebaya',
      penutup: 'pertahankan konsistensi capaian tersebut sebagai inspirasi bagi teman sebaya dan terus kembangkan potensi yang sudah tampak menonjol',
      awalan: '',
      sambung: ', serta '
    },
    L3: {
      narasi: 'mampu menerapkan aspek {{aspek}} secara konsisten dalam setiap aktivitas kegiatan',
      penutup: 'terus menjaga konsistensi capaian tersebut',
      awalan: 'Ke depan, murid diharapkan dapat ',
      sambung: ' serta '
    },
    L2: {
      narasi: 'mulai membiasakan diri pada aspek {{aspek}} dan masih memerlukan penguatan melalui pendampingan guru',
      penutup: 'lebih mandiri dan lebih percaya diri dalam mengikuti kegiatan',
      awalan: 'Ke depan, murid perlu terus didampingi agar ',
      sambung: ' serta '
    },
    L1: {
      narasi: 'masih memerlukan bimbingan intensif pada aspek {{aspek}} terutama dalam membangun kebiasaan dan kedisiplinan diri',
      penutup: 'terbiasa berpartisipasi aktif dalam kegiatan',
      awalan: 'Ke depan, murid perlu mendapatkan pendampingan rutin dari guru dan orang tua agar ',
      sambung: ' serta '
    }
  };
  function kokurikulerActiveScaleOptions(settingsOverride) {
    if (!settingsOverride && KOKURIKULER_CACHE && Array.isArray(KOKURIKULER_CACHE.skalaOptions) && KOKURIKULER_CACHE.skalaOptions.length) {
      return KOKURIKULER_CACHE.skalaOptions;
    }
    const sek = settingsOverride || (DATA && DATA.settings) || {};
    const key = String(sek.skalaKokurikuler || '').trim().toUpperCase() === 'KEMENDIKDASMEN' ? 'KEMENDIKDASMEN' : 'PREDIKAT';
    return KOKURIKULER_SCALE_PROFILES_CLIENT[key];
  }
  function normalizeKokurikulerScaleClient(raw, settingsOverride) {
    const s = String(raw === undefined || raw === null ? '' : raw).trim();
    if (!s) return '';
    const up = s.toUpperCase();
    if (/^L[1-4]$/.test(up)) return up;
    // Nama profil aktif dicocokkan lebih dulu: di profil Predikat "Mulai
    // Berkembang" berarti L2, bukan L1 seperti di profil Kemendikdasmen.
    const opts = kokurikulerActiveScaleOptions(settingsOverride);
    const hit = opts.find(o => String(o.nama || '').toUpperCase() === up);
    if (hit) return normalizeKokurikulerScaleClient(hit.kode, settingsOverride);
    if (up === 'BB' || up === 'BELUM BERKEMBANG' || up === 'MULAI BERKEMBANG') return 'L1';
    if (up === 'MB' || up === 'BERKEMBANG') return 'L2';
    if (up === 'BSH' || up === 'CAKAP' || up === 'CAKAP (STANDAR SMP)' || up === 'BERKEMBANG SESUAI HARAPAN') return 'L3';
    if (up === 'SB' || up === 'MAHIR' || up === 'SANGAT BERKEMBANG' || up === 'SUDAH BERKEMBANG') return 'L4';
    return '';
  }
  /** Label tampilan sebuah level sesuai profil skala aktif dari server. */
  function kokurikulerScaleLabelClient(level, settingsOverride) {
    const opts = kokurikulerActiveScaleOptions(settingsOverride);
    const found = opts.find(o => o.kode === level || normalizeKokurikulerScaleClient(o.kode, settingsOverride) === level);
    if (found) return found.nama;
    const idx = KOKURIKULER_LEVELS.indexOf(level);
    return idx >= 0 ? (KOKURIKULER_SCALES[idx] || level) : level;
  }
  function kokurikulerJoinListClient(list) {
    const arr = (list || []).filter(x => !!x);
    if (!arr.length) return '';
    if (arr.length === 1) return arr[0];
    return arr.slice(0, -1).join(', ') + ', dan ' + arr[arr.length - 1];
  }
  /** Kecilkan huruf awal saja — singkatan seperti "Tuhan YME" harus tetap kapital. */
  function kokurikulerLowerFirstClient(text) {
    const s = String(text === undefined || text === null ? '' : text);
    return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
  }
  /** Predikat satu kegiatan = modus nilai dimensi; seri → tahap tertinggi. */
  function kokurikulerPredikatLevelClient(dimensiNilai, dimensiTarget) {
    const dn = dimensiNilai || {};
    const keys = (dimensiTarget && dimensiTarget.length ? dimensiTarget : Object.keys(dn)).filter(k => !!dn[k]);
    if (!keys.length) return '';
    const counts = {};
    keys.forEach(k => { counts[dn[k]] = (counts[dn[k]] || 0) + 1; });
    let best = '', bestN = 0;
    KOKURIKULER_LEVELS.forEach(lv => {
      const n = counts[lv] || 0;
      if (!n) return;
      if (n > bestN || (n === bestN && lv > best)) { best = lv; bestN = n; }
    });
    return best;
  }
  function expandKokurikulerNarasiClient(template, ctx) {
    return String(template || '')
      .replace(/\{\{aspek\}\}/gi, ctx.aspek || 'aspek yang dinilai')
      .replace(/\{\{tema\}\}/gi, ctx.tema || '')
      .replace(/\{\{tujuan\}\}/gi, ctx.tujuan || '')
      .replace(/\{\{judul\}\}/gi, ctx.judul || '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  /**
   * Susun paragraf rapor dari satu/lebih kegiatan — cermin dari
   * buildKokurikulerNarrative_ di Code.gs, supaya tombol "Susun Deskripsi"
   * menghasilkan teks yang sama persis dengan yang tercetak di rapor.
   */
  function buildKokurikulerNarrativeClient(entries) {
    const d = KOKURIKULER_CACHE || {};
    // narasiTemplates = preset + suntingan sekolah, sudah digabung server.
    // Memakai narasiBank saja akan melewatkan frasa bawaan preset sehingga
    // deskripsi di UI berbeda dari yang tercetak di rapor.
    const templates = d.narasiTemplates || {};
    const dimMap = (d.dimensiList || DIMENSI_PROFIL_DEFAULT).reduce((m, x) => { m[x.kode] = x; return m; }, {});
    const blocks = [], closings = [];
    let closingMeta = null;
    (entries || []).forEach(e => {
      const dn = (e && e.dimensiNilai) || {};
      const level = kokurikulerPredikatLevelClient(dn, e.dimensiTarget);
      if (!level) return;
      const rawDims = ((e.dimensiTarget && e.dimensiTarget.length ? e.dimensiTarget : Object.keys(dn)) || []).filter(k => !!dimMap[k]);
      const dims = kokurikulerOrderDimsClient(e.judul, rawDims);
      if (!dims.length) return;
      const aspek = kokurikulerJoinListClient(dims.map(k => kokurikulerLowerFirstClient(dimMap[k].aspek || dimMap[k].nama)));
      const key = String(e.judul || '').trim().toLowerCase();
      const base = ((templates[key] && templates[key].templates) || {})[level] || {};
      const def = KOKURIKULER_NARASI_DEFAULT[level];
      const tpl = {
        narasi: base.narasi || def.narasi,
        penutup: base.penutup || def.penutup,
        awalan: def.awalan || '',
        sambung: def.sambung || ', serta '
      };
      const ctx = { aspek: aspek, tema: e.tema, tujuan: e.tujuan, judul: e.judul };
      const body = expandKokurikulerNarasiClient(tpl.narasi, ctx).replace(/[.\s]+$/, '');
      if (!body) return;
      const closing = expandKokurikulerNarasiClient(tpl.penutup, ctx).replace(/[.\s]+$/, '');
      const lead = blocks.length
        ? 'Sementara pada kegiatan ' + e.judul + ', murid '
        : 'Pada semester ini, dalam kegiatan ' + e.judul + ', murid ';
      blocks.push(lead + body + '.');
      if (closing) {
        closings.push(closing);
        if (!closingMeta) closingMeta = tpl;
      }
    });
    if (!blocks.length) return '';
    let out = blocks.join(' ');
    if (closings.length) {
      const meta = closingMeta || KOKURIKULER_NARASI_DEFAULT.L3;
      const awalan = String(meta.awalan || '');
      const sambung = String(meta.sambung || ', serta ');
      const frags = awalan
        ? closings.map(c => kokurikulerLowerFirstClient(c))
        : closings.map((c, i) => i === 0 ? c.charAt(0).toUpperCase() + c.slice(1) : kokurikulerLowerFirstClient(c));
      out += ' ' + awalan + frags.join(sambung) + '.';
    }
    return out;
  }

  function renderKokurikulerDimCheckboxes(selected) {
    const grid = $('#k-dim-grid'); if (!grid) return;
    const list = (KOKURIKULER_CACHE && KOKURIKULER_CACHE.dimensiList) || DIMENSI_PROFIL_DEFAULT;
    const sel = new Set(Array.isArray(selected) ? selected : []);
    grid.replaceChildren();
    list.forEach(d => {
      const lbl = document.createElement('label');
      lbl.className = 'role-check-pill';
      lbl.style.borderColor = sel.has(d.kode) ? 'var(--red)' : 'var(--border)';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.className = 'k-dim-cb'; cb.value = d.kode;
      cb.checked = sel.has(d.kode);
      cb.onchange = () => { lbl.style.borderColor = cb.checked ? 'var(--red)' : 'var(--border)'; };
      const txt = document.createElement('span');
      txt.textContent = d.singkat || d.nama;
      txt.title = d.nama;
      lbl.appendChild(cb);
      lbl.appendChild(txt);
      grid.appendChild(lbl);
    });
  }
  function renderKokurikulerTargetClasses(preChecked) {
    const grid = $('#k-target-classes-grid'); if (!grid) return;
    const classes = (KOKURIKULER_CACHE && Array.isArray(KOKURIKULER_CACHE.allClasses) && KOKURIKULER_CACHE.allClasses.length)
      ? KOKURIKULER_CACHE.allClasses
      : ((DATA && DATA.kelas) || []);
    const activeCls = $('#k-kelas')?.value || '';
    const judulNow = ($('#k-judul')?.value || '').trim().toLowerCase();
    const catEntry = ((KOKURIKULER_CACHE && KOKURIKULER_CACHE.katalogProgram) || []).find(p => p.key === judulNow);
    const alreadySet = new Set((catEntry && catEntry.assignedClasses) || []);
    const selectedSet = new Set(Array.isArray(preChecked) && preChecked.length ? preChecked : (activeCls ? [activeCls] : []));
    grid.replaceChildren();
    classes.forEach(cls => {
      const lbl = document.createElement('label');
      lbl.className = 'role-check-pill';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.className = 'k-target-cls-cb'; cb.value = cls;
      cb.checked = selectedSet.has(cls);
      const txt = document.createElement('span');
      txt.textContent = cls + (alreadySet.has(cls) ? ' ✓' : '');
      if (alreadySet.has(cls)) txt.title = 'Program ini sudah aktif di kelas ' + cls;
      lbl.append(cb, txt);
      grid.appendChild(lbl);
    });
  }
  function renderKokurikulerCatalogSelect() {
    const sel = $('#k-program-select'); if (!sel) return;
    const list = (KOKURIKULER_CACHE && KOKURIKULER_CACHE.katalogProgram) || [];
    const prev = sel.value;
    sel.replaceChildren();
    const def = document.createElement('option');
    def.value = ''; def.textContent = list.length ? '-Pilih Program Kokurikuler Sekolah-' : '-Belum Ada Program Tersimpan-';
    sel.appendChild(def);
    list.forEach((p, idx) => {
      const opt = document.createElement('option');
      opt.value = String(idx);
      const clsCount = (p.assignedClasses || []).length;
      const srcTag = p.source === 'sekolah' ? ('Sekolah · ' + clsCount + ' kelas') : 'Program Inti Sekolah';
      opt.textContent = p.judul + ' (' + srcTag + ')';
      sel.appendChild(opt);
    });
    if (prev && list[Number(prev)]) sel.value = prev;
  }
  function applyKokurikulerPreset() {
    if (!isKokWaka()) return;
    const idxStr = $('#k-program-select')?.value;
    const list = (KOKURIKULER_CACHE && KOKURIKULER_CACHE.katalogProgram) || [];
    const item = idxStr !== '' ? list[Number(idxStr)] : null;
    if (!item) return toast('Pilih program dari daftar terlebih dahulu.', false);
    if ($('#k-edit-id')) $('#k-edit-id').value = '';
    if ($('#k-judul')) $('#k-judul').value = item.judul || '';
    if ($('#k-tema')) $('#k-tema').value = item.tema || '';
    if ($('#k-tujuan')) $('#k-tujuan').value = item.tujuan || '';
    if ($('#k-target-classes-wrap')) $('#k-target-classes-wrap').classList.remove('hidden');
    if ($('#k-form-title')) $('#k-form-title').textContent = 'Tetapkan Program: ' + item.judul;
    renderKokurikulerDimCheckboxes(item.dimensiTarget || []);
    renderKokurikulerTargetClasses();
    const hint = $('#k-program-status-hint');
    if (hint) {
      const assigned = item.assignedClasses || [];
      hint.textContent = assigned.length
        ? 'Sudah aktif di kelas: ' + assigned.join(', ') + '. Centang kelas lain untuk menerapkan program ini.'
        : 'Program siap ditetapkan. Centang kelas yang mengikuti program ini lalu klik Simpan & Tetapkan Program.';
    }
  }
  function selectAllKokClasses() {
    $$('#k-target-classes-grid .k-target-cls-cb').forEach(cb => { cb.checked = true; });
  }
  function clearKokClasses() {
    const activeCls = $('#k-kelas')?.value || '';
    $$('#k-target-classes-grid .k-target-cls-cb').forEach(cb => { cb.checked = !!(activeCls && cb.value === activeCls); });
  }
  function resetKokurikulerForm() {
    if ($('#k-edit-id')) $('#k-edit-id').value = '';
    if ($('#k-judul')) $('#k-judul').value = '';
    if ($('#k-tema')) $('#k-tema').value = '';
    if ($('#k-tujuan')) $('#k-tujuan').value = '';
    if ($('#k-program-select')) $('#k-program-select').value = '';
    if ($('#k-target-classes-wrap')) $('#k-target-classes-wrap').classList.remove('hidden');
    if ($('#k-form-title')) $('#k-form-title').textContent = 'Tambah / Ubah Kegiatan Kokurikuler';
    renderKokurikulerDimCheckboxes([]);
    renderKokurikulerTargetClasses();
  }
  function renderKokurikulerActivityList() {
    const box = $('#k-act-list'); if (!box) return;
    box.replaceChildren();
    const d = KOKURIKULER_CACHE;
    const kegList = (d && d.kegiatan) || [];
    const siswaList = (d && d.siswa) || [];
    const nilaiList = (d && d.nilai) || [];
    const dimMap = ((d && d.dimensiList) || DIMENSI_PROFIL_DEFAULT).reduce((m, x) => { m[x.kode] = x; return m; }, {});
    const sumEl = $('#k-summary');
    if (sumEl) {
      sumEl.textContent = kegList.length + ' kegiatan · ' + siswaList.length + ' siswa';
      sumEl.className = 'badge ' + (kegList.length ? 'badge-ok' : 'badge-neutral');
    }
    if (!kegList.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state lg:col-span-2';
      empty.textContent = KOK_FORM_HIDDEN
        ? 'Belum ada program kokurikuler untuk kelas ini.'
        : (isKokWaka()
          ? 'Belum ada program kokurikuler pada kelas ini. Pilih dari bank program di bawah untuk menetapkan ke kelas.'
          : 'Belum ada program kokurikuler yang ditetapkan oleh Waka Kurikulum untuk kelas ini.');
      box.appendChild(empty);
      return;
    }
    const activeSel = $('#k-kegiatan-select')?.value || '';
    kegList.forEach(keg => {
      const scoredCount = nilaiList.filter(n => n.kegiatanId === keg.id && (Object.keys(n.dimensiNilai || {}).length > 0 || String(n.deskripsi || '').trim())).length;
      const card = document.createElement('article');
      card.className = 'notion-card';
      if (keg.id === activeSel) card.style.borderColor = 'var(--red)';

      const top = document.createElement('div'); top.className = 'notion-card-top';
      const tags = document.createElement('div'); tags.className = 'notion-meta-tags';
      if (keg.tema) {
        const tm = document.createElement('span'); tm.className = 'notion-tag notion-tag--capaian'; tm.textContent = keg.tema; tags.appendChild(tm);
      }
      const prog = document.createElement('span');
      prog.className = 'badge ' + (siswaList.length && scoredCount >= siswaList.length ? 'badge-ok' : scoredCount > 0 ? 'badge-warn' : 'badge-neutral');
      prog.textContent = scoredCount + '/' + siswaList.length + ' dinilai';
      top.appendChild(tags); top.appendChild(prog);

      const title = document.createElement('h5'); title.className = 'notion-card-title'; title.textContent = keg.judul;
      card.appendChild(top); card.appendChild(title);
      if (keg.tujuan) {
        const p = document.createElement('p'); p.className = 'text-xs text-gray-600 mb-2'; p.textContent = keg.tujuan; card.appendChild(p);
      }
      const dimsWrap = document.createElement('div'); dimsWrap.className = 'notion-props';
      (keg.dimensiTarget || []).forEach(dk => {
        const chip = document.createElement('span'); chip.className = 'notion-tag';
        chip.textContent = (dimMap[dk] && dimMap[dk].singkat) || dk;
        dimsWrap.appendChild(chip);
      });
      card.appendChild(dimsWrap);

      const actions = document.createElement('div'); actions.className = 'notion-actions';
      const pri = document.createElement('button'); pri.type = 'button';
      pri.className = 'notion-btn notion-btn--primary';
      pri.dataset.action = 'selectKokurikulerAct'; pri.dataset.id = keg.id;
      const priIcon = document.createElement('i'); priIcon.className = 'fas fa-clipboard-check mr-1'; priIcon.setAttribute('aria-hidden', 'true');
      pri.append(priIcon, document.createTextNode(isKokWalas() ? 'Isi Nilai Siswa' : 'Lihat Nilai'));
      actions.appendChild(pri);
      if (!KOK_FORM_HIDDEN) {
        actions.appendChild(makeIconBtn({ className: 'notion-btn btn-icon-only kok-waka-only', icon: 'fa-pen', title: 'Ubah kegiatan ' + (keg.judul || ''), ariaLabel: 'Ubah kegiatan kokurikuler', action: 'editKokurikulerAct', dataset: { id: keg.id } }));
        actions.appendChild(makeIconBtn({ className: 'notion-btn btn-icon-only btn-icon-danger kok-waka-only', icon: 'fa-trash-alt', title: 'Hapus kegiatan ' + (keg.judul || ''), ariaLabel: 'Hapus kegiatan kokurikuler', action: 'deleteKokurikulerAct', dataset: { id: keg.id } }));
      }
      card.appendChild(actions);
      box.appendChild(card);
    });
  }
  function getActiveKokurikulerActivity() {
    const id = $('#k-kegiatan-select')?.value || '';
    const list = (KOKURIKULER_CACHE && KOKURIKULER_CACHE.kegiatan) || [];
    return list.find(x => x.id === id) || null;
  }
  function renderKokurikulerScoreTable() {
    const tbl = $('#k-table'); if (!tbl) return;
    const d = KOKURIKULER_CACHE;
    const keg = getActiveKokurikulerActivity();
    if (!d || !keg) {
      tbl.innerHTML = '<div class="empty-state">' + (isKokWaka() ? 'Pilih atau tetapkan kegiatan kokurikuler terlebih dahulu pada Tab 1.' : 'Belum ada kegiatan kokurikuler yang diprogramkan oleh Waka Kurikulum pada kelas ini.') + '</div>';
      return;
    }
    const siswa = d.siswa || [];
    if (!siswa.length) {
      tbl.innerHTML = '<div class="empty-state">Belum ada siswa aktif pada kelas ini.</div>';
      return;
    }
    const dims = keg.dimensiTarget && keg.dimensiTarget.length ? keg.dimensiTarget : [];
    const dimMap = (d.dimensiList || DIMENSI_PROFIL_DEFAULT).reduce((m, x) => { m[x.kode] = x; return m; }, {});
    const valByNis = {};
    (d.nilai || []).filter(n => n.kegiatanId === keg.id).forEach(n => { valByNis[n.nis] = n; });
    // value = kode level (L1..L4) supaya arti nilai tidak bergeser saat profil
    // penamaan diganti; label = nama tahap sesuai profil aktif.
    const scOpts = Array.isArray(d.skalaOptions) && d.skalaOptions.length
      ? '<option value="">-</option>' + d.skalaOptions.map(s => '<option value="' + esc(s.kode) + '">' + esc(s.nama) + '</option>').join('')
      : '<option value="">-</option>' + KOKURIKULER_LEVELS.map((lv, i) => '<option value="' + lv + '">' + esc(KOKURIKULER_SCALES[i] || lv) + '</option>').join('');

    let html = '<table class="data-table" style="min-width:' + (340 + dims.length * 145) + 'px"><thead><tr>'
      + '<th style="width:42px">No</th><th style="width:95px">NIS</th><th style="width:190px">Nama Siswa</th>';
    dims.forEach(dk => {
      const info = dimMap[dk];
      html += '<th class="center" style="min-width:138px" title="' + esc(info ? info.nama : dk) + '">' + esc(info ? info.singkat : dk) + '</th>';
    });
    html += '</tr></thead><tbody>';

    siswa.forEach((s, idx) => {
      html += '<tr data-nis="' + esc(s.nis) + '"><td>' + (idx + 1) + '</td><td class="mono text-xs">' + esc(s.nis) + '</td><td class="font-semibold">' + esc(s.nama) + '</td>';
      dims.forEach(dk => {
        html += '<td class="center"><select class="k-dim-val" data-dim="' + esc(dk) + '">' + scOpts + '</select></td>';
      });
      html += '</tr>';
    });
    tbl.innerHTML = html + '</tbody></table>';

    $$('#k-table tr[data-nis]').forEach(row => {
      const entry = valByNis[row.dataset.nis];
      if (!entry) return;
      row.querySelectorAll('.k-dim-val').forEach(sel => {
        const rawV = (entry.dimensiNilai || {})[sel.dataset.dim];
        const v = normalizeKokurikulerScaleClient(rawV);
        if (v) sel.value = v;
      });
    });
    const optList = Array.isArray(d.skalaOptions) && d.skalaOptions.length
      ? d.skalaOptions
      : KOKURIKULER_LEVELS.map((lv, i) => ({ kode: lv, nama: KOKURIKULER_SCALES[i] || lv }));
    const hintEl = $('#k-skala-hint');
    if (hintEl) {
      hintEl.textContent = 'Skala ' + (d.skalaProfil === 'PREDIKAT' ? 'Predikat' : 'Kemendikdasmen 2025') + ': '
        + optList.map(o => o.nama).join(' · ')
        + (d.skalaProfil === 'PREDIKAT' ? '' : '');
    }
    // Label tombol ikut penamaan aktif: "Cakap" tidak bermakna di profil Predikat.
    const bshBtn = $('#k-bsh-all-btn');
    if (bshBtn) {
      const std = kokurikulerScaleLabelClient('L3');
      bshBtn.innerHTML = '<i class="fas fa-check-double mr-1" aria-hidden="true"></i> Terapkan ' + esc(std) + ' Kosong';
      bshBtn.title = 'Isi semua sel dimensi yang masih kosong dengan ' + std;
    }
    safeMsg('k-score-status', siswa.length + ' siswa dimuat pada "' + keg.judul + '".', true);
    const nilaiLocked = !isKokWalas();
    $$('#k-table select, #k-table textarea, #k-table input').forEach(el => { el.disabled = nilaiLocked; });
    draftSetBaseline('kokurikuler');
    if (isKokWalas()) draftOfferRestore('kokurikuler');
  }
  function getKokurikulerRekapRows() {
    if (!isKokWaka() || !KOKURIKULER_CACHE) return [];
    const d = KOKURIKULER_CACHE;
    if (Array.isArray(d.rekapRapor) && d.rekapRapor.length) return d.rekapRapor;
    const kegList = d.kegiatan || [];
    const valByPair = {};
    (d.nilai || []).forEach(n => { valByPair[n.nis + '|' + n.kegiatanId] = n; });
    return (d.siswa || []).map(stu => {
      const entries = [], kegInfo = [];
      kegList.forEach(keg => {
        const v = valByPair[stu.nis + '|' + keg.id];
        if (!v || !Object.keys(v.dimensiNilai || {}).length) return;
        const lv = kokurikulerPredikatLevelClient(v.dimensiNilai, keg.dimensiTarget);
        entries.push({ judul: keg.judul, tema: keg.tema, tujuan: keg.tujuan, dimensiTarget: keg.dimensiTarget, dimensiNilai: v.dimensiNilai });
        kegInfo.push({ kegiatanId: keg.id, judul: keg.judul, predikatLevel: lv, predikat: kokurikulerScaleLabelClient(lv) });
      });
      return { nis: stu.nis, nama: stu.nama, kegiatan: kegInfo, narasiRapor: entries.length ? buildKokurikulerNarrativeClient(entries) : '' };
    });
  }
  function renderKokurikulerRekapTable() {
    const box = $('#k-rekap-table');
    const sum = $('#k-rekap-summary');
    if (!box) return;
    if (!isKokWaka()) {
      box.replaceChildren();
      if (sum) { sum.textContent = ''; sum.className = 'badge badge-neutral'; }
      return;
    }
    const allRows = getKokurikulerRekapRows();
    const readyCount = allRows.filter(r => !!String(r.narasiRapor || '').trim()).length;
    if (sum) {
      sum.textContent = readyCount + ' / ' + allRows.length + ' siswa siap cetak';
      sum.className = 'badge ' + (allRows.length && readyCount >= allRows.length ? 'badge-ok' : readyCount > 0 ? 'badge-warn' : 'badge-neutral');
    }
    if (!allRows.length) {
      box.innerHTML = '<div class="empty-state">Pilih kelas terlebih dahulu untuk melihat daftar deskripsi kokurikuler siswa.</div>';
      return;
    }
    const q = ($('#k-rekap-search')?.value || '').trim().toLowerCase();
    const rows = q
      ? allRows.filter(r => String(r.nis || '').toLowerCase().includes(q) || String(r.nama || '').toLowerCase().includes(q) || String(r.narasiRapor || '').toLowerCase().includes(q))
      : allRows;
    if (!rows.length) {
      box.innerHTML = '<div class="empty-state">Tidak ada siswa yang cocok dengan "' + esc(q) + '".</div>';
      return;
    }
    let html = '<table class="data-table" style="min-width:780px"><thead><tr>'
      + '<th style="width:42px">No</th><th style="width:92px">NIS</th><th style="width:190px">Nama Siswa</th>'
      + '<th style="width:220px">Capaian Program</th><th>Kalimat Deskripsi Kokurikuler di Rapor</th>'
      + '</tr></thead><tbody>';
    rows.forEach((r, idx) => {
      const chips = (r.kegiatan || []).length
        ? r.kegiatan.map(k => '<div class="mb-1 last:mb-0"><span class="font-semibold">' + esc(k.judul) + ':</span> <span class="badge ' + (k.predikatLevel === 'L4' || k.predikatLevel === 'L3' ? 'badge-ok' : 'badge-warn') + '">' + esc(k.predikat || '-') + '</span></div>').join('')
        : '<span class="italic text-gray-400">Belum dinilai</span>';
      const narHtml = r.narasiRapor
        ? '<span class="leading-relaxed">' + esc(r.narasiRapor) + '</span>'
        : '<span class="italic text-gray-400">Belum ada nilai dimensi — belum muncul di rapor.</span>';
      html += '<tr><td>' + (idx + 1) + '</td><td class="mono text-xs">' + esc(r.nis) + '</td><td class="font-semibold">' + esc(r.nama) + '</td>'
        + '<td class="text-xs">' + chips + '</td>'
        + '<td class="text-xs" style="white-space:normal;line-height:1.55">' + narHtml + '</td></tr>';
    });
    box.innerHTML = html + '</tbody></table>';
  }
  function exportKokurikulerRekapExcel() {
    if (!isKokWaka()) return toast('Menu ini khusus untuk Waka Kurikulum.', false);
    const rows = getKokurikulerRekapRows();
    if (!rows.length) return toast('Pilih kelas dan muat data siswa terlebih dahulu.', false);
    const kelas = $('#k-kelas')?.value || 'kelas';
    const header = ['No', 'NIS', 'Nama Siswa', 'Capaian Program', 'Kalimat Deskripsi Kokurikuler di Rapor'];
    const aoa = [header, ...rows.map((r, idx) => [
      idx + 1,
      String(r.nis || ''),
      r.nama || '',
      (r.kegiatan || []).map(k => k.judul + ': ' + (k.predikat || '-')).join('; ') || '-',
      r.narasiRapor || ''
    ])];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), ('Kokurikuler ' + kelas).slice(0, 31));
    XLSX.writeFile(wb, ('rekap-deskripsi-kokurikuler-' + kelas).replace(/[^A-Za-z0-9_-]+/g, '_') + '.xlsx');
  }

  async function loadKokurikuler(preferredActId) {
    const kelas = $('#k-kelas')?.value || '', semester = $('#k-sem')?.value || '', tahunAjaran = $('#k-thn')?.value || '';
    if (!kelas) {
      KOKURIKULER_CACHE = null;
      if ($('#k-summary')) { $('#k-summary').textContent = 'Pilih kelas terlebih dahulu'; $('#k-summary').className = 'badge badge-neutral'; }
      if ($('#k-act-list')) $('#k-act-list').innerHTML = '<div class="empty-state lg:col-span-2">Pilih kelas terlebih dahulu untuk memuat kegiatan kokurikuler.</div>';
      renderKokurikulerScoreTable();
      renderKokurikulerRekapTable();
      return;
    }
    const seq = ++kokurikulerSeq;
    try {
      const data = await api('getKokurikulerData', { kelas, semester, tahunAjaran });
      if (seq !== kokurikulerSeq) return;
      KOKURIKULER_CACHE = data;
      const sel = $('#k-kegiatan-select');
      const prevId = preferredActId || (sel ? sel.value : '');
      const kegs = data.kegiatan || [];
      if (sel) {
        setOptions(sel, kegs.map(k => [k.id, k.judul + (k.tema ? ' — ' + k.tema : '')]), kegs.length ? false : '-Belum Ada Kegiatan-');
        if (prevId && kegs.some(k => k.id === prevId)) sel.value = prevId;
        else if (kegs.length) sel.value = kegs[0].id;
      }
      if (!($('#k-dim-grid')?.children.length)) renderKokurikulerDimCheckboxes([]);
      renderKokurikulerCatalogSelect();
      renderKokurikulerTargetClasses();
      renderKokurikulerActivityList();
      renderKokurikulerScoreTable();
      renderKokurikulerRekapTable();
      renderKokurikulerNarasiForm();
    } catch (e) {
      if (seq === kokurikulerSeq) {
        if ($('#k-summary')) { $('#k-summary').textContent = 'Gagal memuat'; $('#k-summary').className = 'badge badge-bad'; }
        if ($('#k-rekap-summary')) { $('#k-rekap-summary').textContent = 'Gagal memuat'; $('#k-rekap-summary').className = 'badge badge-bad'; }
        safeMsg('k-act-status', e.message, false);
      }
    }
  }

  // ---------- Tab 3: Bank Narasi Rapor ----------
  /** Daftar program unik pada kelas+periode aktif (bank disimpan per judul). */
  function kokurikulerNarasiPrograms() {
    const d = KOKURIKULER_CACHE;
    if (!d) return [];
    const seen = new Set(), out = [];
    (d.kegiatan || []).forEach(k => {
      const key = String(k.judul || '').trim().toLowerCase();
      if (!key || seen.has(key)) return;
      seen.add(key);
      out.push({ key: key, judul: k.judul, tema: k.tema, tujuan: k.tujuan, dimensiTarget: k.dimensiTarget });
    });
    return out;
  }
  function currentKokurikulerNarasiProgram() {
    const list = kokurikulerNarasiPrograms();
    const key = $('#k-narasi-program')?.value || '';
    return list.find(p => p.key === key) || null;
  }
  function renderKokurikulerNarasiForm() {
    const sel = $('#k-narasi-program');
    if (!sel) return;
    const list = kokurikulerNarasiPrograms();
    const prev = sel.value;
    sel.replaceChildren();
    const def = document.createElement('option');
    def.value = '';
    def.textContent = list.length ? '-Pilih Program Kokurikuler-' : '-Belum Ada Program pada Kelas Ini-';
    sel.appendChild(def);
    list.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.key;
      opt.textContent = p.judul;
      sel.appendChild(opt);
    });
    if (prev && list.some(p => p.key === prev)) sel.value = prev;
    else if (list.length) sel.value = list[0].key;
    const lvSel = $('#k-narasi-preview-level');
    if (lvSel) {
      const opts = Array.isArray((KOKURIKULER_CACHE || {}).skalaOptions) && KOKURIKULER_CACHE.skalaOptions.length
        ? KOKURIKULER_CACHE.skalaOptions
        : KOKURIKULER_LEVELS.map((lv, i) => ({ kode: lv, nama: KOKURIKULER_SCALES[i] || lv }));
      const prevLv = lvSel.value;
      lvSel.replaceChildren();
      opts.forEach(o => {
        const opt = document.createElement('option');
        opt.value = o.kode;
        opt.textContent = 'Tahap: ' + o.nama;
        lvSel.appendChild(opt);
      });
      lvSel.value = prevLv || 'L4';
    }
    renderKokurikulerNarasiEditor();
  }
  function renderKokurikulerNarasiEditor() {
    const box = $('#k-narasi-editor');
    if (!box) return;
    const prog = currentKokurikulerNarasiProgram();
    if (!prog) {
      box.innerHTML = '<div class="empty-state">Pilih kelas dan program kokurikuler terlebih dahulu pada Tab 1 &amp; Tab 2.</div>';
      const prev = $('#k-narasi-preview');
      if (prev) prev.textContent = 'Belum ada program untuk dipratinjau.';
      return;
    }
    const d = KOKURIKULER_CACHE || {};
    const templates = (d.narasiTemplates && d.narasiTemplates[prog.key] && d.narasiTemplates[prog.key].templates)
      || (d.narasiBank && d.narasiBank[prog.key])
      || (d.narasiDefault || KOKURIKULER_NARASI_DEFAULT);
    const opts = Array.isArray(d.skalaOptions) && d.skalaOptions.length
      ? d.skalaOptions
      : KOKURIKULER_LEVELS.map((lv, i) => ({ kode: lv, nama: KOKURIKULER_SCALES[i] || lv }));
    const dimMap = (d.dimensiList || DIMENSI_PROFIL_DEFAULT).reduce((m, x) => { m[x.kode] = x; return m; }, {});
    const aspekContoh = kokurikulerJoinListClient((prog.dimensiTarget || []).map(k => kokurikulerLowerFirstClient((dimMap[k] && (dimMap[k].aspek || dimMap[k].nama)) || k)));
    box.innerHTML = opts.map(o => {
      const t = templates[o.kode] || {};
      return '<div class="subpanel-card">'
        + '<div class="flex items-center justify-between gap-2 mb-2">'
        + '<span class="field-label mb-0" style="font-size:.9rem">' + esc(o.nama) + '</span>'
        + '<button type="button" class="btn-secondary btn-xs" data-action="insertKokNarasiAspek" data-level="' + esc(o.kode) + '">Sisipkan {{aspek}}</button>'
        + '</div>'
        + '<label class="field-label" for="k-nar-' + esc(o.kode) + '">Kalimat capaian (diawali kata kerja, mis. "menunjukkan penguasaan…")</label>'
        + '<textarea id="k-nar-' + esc(o.kode) + '" class="input-field k-nar-body" data-level="' + esc(o.kode) + '" rows="3" maxlength="600" placeholder="' + esc('Contoh: menunjukkan penguasaan yang sangat baik pada aspek ' + (aspekContoh || 'yang dinilai') + ' melalui pembiasaan harian') + '">' + esc(t.narasi || '') + '</textarea>'
        + '<label class="field-label mt-2" for="k-pen-' + esc(o.kode) + '">Kalimat saran/penutup (opsional)</label>'
        + '<textarea id="k-pen-' + esc(o.kode) + '" class="input-field k-nar-closing" data-level="' + esc(o.kode) + '" rows="2" maxlength="400" placeholder="Contoh: Pertahankan konsistensi ibadah dan adab harian sebagai teladan bagi teman sebaya.">' + esc(t.penutup || '') + '</textarea>'
        + '</div>';
    }).join('');
  }
  function insertKokNarasiAspek(button) {
    const level = button?.dataset?.level || '';
    const ta = $('#k-nar-' + level) || $('#k-pen-' + level);
    if (!ta) return;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? start;
    const token = '{{aspek}}';
    ta.value = ta.value.slice(0, start) + token + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + token.length;
  }
  function resetKokurikulerNarasi() {
    $$('#k-narasi-editor .k-nar-body, #k-narasi-editor .k-nar-closing').forEach(el => { el.value = ''; });
    safeMsg('k-narasi-status', 'Form dikosongkan. Simpan untuk kembali memakai kalimat bawaan.', true);
  }
  async function loadKokurikulerNarasi(button) {
    const prog = currentKokurikulerNarasiProgram();
    if (!prog) return toast('Pilih program kokurikuler terlebih dahulu.', false);
    setBusy(button, true, 'Memuat…');
    try {
      await loadKokurikuler();
      renderKokurikulerNarasiForm();
      safeMsg('k-narasi-status', 'Narasi tersimpan untuk "' + prog.judul + '" dimuat.', true);
    } catch (e) { safeMsg('k-narasi-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function collectKokurikulerNarasiRows() {
    const rows = [];
    $$('#k-narasi-editor .k-nar-body').forEach(ta => {
      const lv = ta.dataset.level;
      const closing = $('#k-pen-' + lv);
      rows.push({ level: lv, narasi: ta.value.trim(), penutup: closing ? closing.value.trim() : '' });
    });
    return rows;
  }
  async function saveKokurikulerNarasi(button) {
    if (!isKokWaka()) return toast('Hanya Waka Kurikulum yang dapat menyusun bank narasi.', false);
    const prog = currentKokurikulerNarasiProgram();
    if (!prog) return toast('Pilih program kokurikuler terlebih dahulu.', false);
    const rows = collectKokurikulerNarasiRows();
    if (!rows.length) return toast('Tidak ada narasi untuk disimpan.', false);
    setBusy(button || $('[data-action="saveKokurikulerNarasi"]'), true, 'Menyimpan…');
    try {
      const res = await api('saveKokurikulerNarasi', { judul: prog.judul, rows });
      await loadKokurikuler();
      renderKokurikulerNarasiForm();
      safeMsg('k-narasi-status', 'Bank narasi "' + prog.judul + '" tersimpan (' + ((res.updated || 0) + (res.inserted || 0)) + ' tahap' + (res.cleared ? ', ' + res.cleared + ' dikosongkan' : '') + ').', true);
    } catch (e) { safeMsg('k-narasi-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveKokurikulerNarasi"]'), false); }
  }
  async function previewKokurikulerNarasi(button) {
    const prog = currentKokurikulerNarasiProgram();
    const prev = $('#k-narasi-preview');
    if (!prog) { if (prev) prev.textContent = 'Pilih program kokurikuler terlebih dahulu.'; return; }
    const level = $('#k-narasi-preview-level')?.value || 'L4';
    // Pratinjau memakai SEMUA program kelas ini supaya bentuk penggabungan
    // antar kegiatan terlihat — persis seperti paragraf rapor sebenarnya.
    const items = kokurikulerNarasiPrograms().map(p => ({
      judul: p.judul, tema: p.tema, tujuan: p.tujuan, dimensiTarget: p.dimensiTarget, level: level
    }));
    setBusy(button, true, 'Menyusun…');
    try {
      const res = await api('previewKokurikulerNarasi', { items });
      if (prev) prev.textContent = res.narasi || 'Belum ada narasi yang bisa disusun — pastikan program memiliki dimensi yang dinilai.';
    } catch (e) {
      if (prev) prev.textContent = 'Gagal menyusun pratinjau: ' + e.message;
    } finally { setBusy(button, false); }
  }
  async function selectKokurikulerAct(button) {
    const id = button?.dataset?.id || '';
    const sel = $('#k-kegiatan-select');
    const curId = sel ? sel.value : '';
    const switching = !!(sel && id && curId !== id);
    if (switching && !(await draftConfirmLeave('kokurikuler', 'Ganti kegiatan kokurikuler sekarang?'))) return;
    if (sel && id) { sel.value = id; selectRemember(sel); }
    renderKokurikulerActivityList();
    if (switching || !draftDirty.kokurikuler || !$('#k-table tr[data-nis]')) {
      renderKokurikulerScoreTable();
    }
    applyReadOnlyContainer('#k-table', 'p-kokurikuler');
    switchKokTab('nilai', true);
    $('#k-score-card')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function editKokurikulerAct(button) {
    if (KOK_FORM_HIDDEN) return;
    if (!isKokWaka()) return toast('Hanya Waka Kurikulum yang dapat mengubah program Kokurikuler.', false);
    const id = button?.dataset?.id || '';
    const keg = ((KOKURIKULER_CACHE && KOKURIKULER_CACHE.kegiatan) || []).find(k => k.id === id);
    if (!keg) return;
    if ($('#k-edit-id')) $('#k-edit-id').value = keg.id;
    if ($('#k-judul')) $('#k-judul').value = keg.judul || '';
    if ($('#k-tema')) $('#k-tema').value = keg.tema || '';
    if ($('#k-tujuan')) $('#k-tujuan').value = keg.tujuan || '';
    if ($('#k-target-classes-wrap')) $('#k-target-classes-wrap').classList.add('hidden');
    if ($('#k-form-title')) $('#k-form-title').textContent = 'Ubah Kegiatan (' + keg.kelas + '): ' + keg.judul;
    renderKokurikulerDimCheckboxes(keg.dimensiTarget || []);
    $('#k-judul')?.focus();
    $('#k-act-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  async function saveKokurikulerKegiatan(button) {
    if (!isKokWaka()) return toast('Hanya Waka Kurikulum yang dapat memilih atau memprogram kegiatan Kokurikuler.', false);
    const kelas = $('#k-kelas')?.value || '', semester = $('#k-sem')?.value || '', tahunAjaran = $('#k-thn')?.value || '';
    if (!semester || !tahunAjaran) return toast('Pastikan periode aktif telah ditetapkan.', false);
    const id = $('#k-edit-id')?.value.trim() || '';
    const judul = $('#k-judul')?.value.trim() || '';
    const tema = $('#k-tema')?.value.trim() || '';
    const tujuan = $('#k-tujuan')?.value.trim() || '';
    const dimensiTarget = kokurikulerOrderDimsClient(judul, $$('#k-dim-grid .k-dim-cb:checked').map(cb => cb.value));
    const checkedClasses = $$('#k-target-classes-grid .k-target-cls-cb:checked').map(cb => cb.value);
    const kelasList = id ? [] : (checkedClasses.length ? checkedClasses : (kelas ? [kelas] : []));
    if (!id && !kelasList.length) return toast('Pilih minimal 1 kelas sasaran program kokurikuler.', false);
    if (!judul) return toast('Judul kegiatan kokurikuler wajib diisi.', false);
    if (!dimensiTarget.length) return toast('Pilih minimal 1 Dimensi Profil Lulusan.', false);
    setBusy(button || $('[data-action="saveKokurikulerKegiatan"]'), true, 'Menyimpan…');
    try {
      const res = await api('saveKokurikulerKegiatan', { id, kelas: kelas || kelasList[0], kelasList, semester, tahunAjaran, judul, tema, tujuan, dimensiTarget });
      resetKokurikulerForm();
      await loadKokurikuler(res && res.id ? res.id : id);
      const summaryTxt = res && res.updated
        ? 'Program kokurikuler diperbarui.'
        : ((res && res.createdCount)
          ? 'Program ditetapkan ke ' + res.createdCount + ' kelas' + (res.skippedCount ? ' (' + res.skippedCount + ' kelas sudah memiliki program ini).' : '.')
          : 'Program sudah tersedia di seluruh kelas yang dipilih.');
      safeMsg('k-act-status', summaryTxt, true);
    } catch (e) { safeMsg('k-act-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveKokurikulerKegiatan"]'), false); }
  }
  async function deleteKokurikulerAct(button) {
    if (!isKokWaka()) return toast('Hanya Waka Kurikulum yang dapat menghapus program Kokurikuler.', false);
    const id = button?.dataset?.id || '';
    const keg = ((KOKURIKULER_CACHE && KOKURIKULER_CACHE.kegiatan) || []).find(k => k.id === id);
    if (!id || !keg) return;
    if (!await confirmBar('Hapus kegiatan "' + keg.judul + '" beserta seluruh nilai siswanya pada periode ini?', 'Hapus Kegiatan')) return;
    setBusy(button, true, 'Menghapus…');
    try {
      await api('deleteKokurikulerKegiatan', { id });
      if ($('#k-edit-id')?.value === id) resetKokurikulerForm();
      await loadKokurikuler();
      safeMsg('k-act-status', 'Kegiatan "' + keg.judul + '" dihapus.', true);
    } catch (e) { safeMsg('k-act-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function applyKokurikulerBshAll() {
    if (!isKokWalas()) return toast('Hanya Wali Kelas yang dapat mengisi nilai Kokurikuler.', false);
    // 'L3' = tahap standar (Cakap di profil Kemendikdasmen, BSH di profil Predikat).
    let changed = 0;
    $$('#k-table .k-dim-val').forEach(sel => {
      if (!sel.value && !sel.disabled) { sel.value = 'L3'; changed++; }
    });
    if (!changed) return toast('Semua kolom dimensi yang kosong sudah terisi.', true);
    draftTouch('kokurikuler');
    safeMsg('k-score-status', changed + ' sel dimensi kosong diisi otomatis dengan tahap standar (' + kokurikulerScaleLabelClient('L3') + ').', true);
  }
  function generateKokurikulerDescAll() {
    if (!isKokWalas()) return toast('Hanya Wali Kelas yang dapat menyusun deskripsi Kokurikuler.', false);
    const keg = getActiveKokurikulerActivity();
    if (!keg) return toast('Pilih kegiatan terlebih dahulu.', false);
    let filled = 0;
    $$('#k-table tr[data-nis]').forEach(row => {
      const desc = row.querySelector('.k-desc');
      if (!desc || desc.value.trim()) return;
      const dimensiNilai = {};
      row.querySelectorAll('.k-dim-val').forEach(sel => {
        if (sel.value) dimensiNilai[sel.dataset.dim] = sel.value;
      });
      if (!Object.keys(dimensiNilai).length) return;
      // Paragraf utuh (bukan daftar "dimensi X tahap Y") agar konsisten dengan
      // narasi yang tercetak pada rapor.
      desc.value = buildKokurikulerNarrativeClient([{
        judul: keg.judul, tema: keg.tema, tujuan: keg.tujuan,
        dimensiTarget: keg.dimensiTarget, dimensiNilai: dimensiNilai
      }]);
      filled++;
    });
    if (!filled) return toast('Tidak ada deskripsi kosong untuk disusun (isi nilai dimensi terlebih dahulu).', false);
    draftTouch('kokurikuler');
    safeMsg('k-score-status', filled + ' deskripsi proses disusun otomatis. Jangan lupa klik Simpan Nilai Kokurikuler.', true);
  }
  function exportKokurikulerExcel() {
    const keg = getActiveKokurikulerActivity();
    if (!keg || !KOKURIKULER_CACHE) return toast('Pilih kegiatan kokurikuler terlebih dahulu.', false);
    const dims = keg.dimensiTarget || [];
    const header = ['NIS', 'Nama Siswa', ...dims];
    // Nilai ditulis sebagai NAMA tahap (bukan kode L3) supaya guru nyaman
    // mengedit di Excel; saat diunggah kembali namanya dinormalkan ke level.
    const rows = $$('#k-table tr[data-nis]').map(row => {
      const nis = row.dataset.nis;
      const nama = row.children[2]?.textContent || '';
      const vals = dims.map(dk => {
        const v = row.querySelector('.k-dim-val[data-dim="' + dk + '"]')?.value || '';
        return v ? kokurikulerScaleLabelClient(v) : '';
      });
      return [nis, nama, ...vals];
    });
    if (!rows.length) return toast('Belum ada data siswa di tabel.', false);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), 'Kokurikuler');
    XLSX.writeFile(wb, ('kokurikuler-' + (KOKURIKULER_CACHE.kelas || 'kelas') + '-' + keg.judul).replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60) + '.xlsx');
  }
  function uploadKokurikulerExcel() {
    if (!isKokWalas()) return toast('Hanya Wali Kelas yang dapat mengisi nilai Kokurikuler.', false);
    const keg = getActiveKokurikulerActivity();
    if (!keg) return toast('Pilih kegiatan terlebih dahulu.', false);
    const file = $('#k-excel')?.files[0];
    if (!file) return toast('Pilih file Excel kokurikuler terlebih dahulu.', false);
    if (file.size > 5 * 1024 * 1024) return toast('Ukuran file maksimal 5 MB.', false);
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const wb = XLSX.read(ev.target.result, { type: 'array' });
        if (!wb.SheetNames.length) return toast('File Excel tidak memiliki worksheet.', false);
        const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
        if (rawRows.length < 2) return toast('Tidak ditemukan baris data setelah header.', false);
        const hdr = (rawRows[0] || []).map(h => String(h || '').trim());
        const nisIdx = hdr.findIndex(h => /^nis$/i.test(h));
        if (nisIdx < 0) return toast('Kolom NIS tidak ditemukan pada file Excel.', false);
        const dimMap = ((KOKURIKULER_CACHE && KOKURIKULER_CACHE.dimensiList) || DIMENSI_PROFIL_DEFAULT)
          .reduce((m, x) => { m[x.kode] = x; return m; }, {});
        const dimIdx = {};
        (keg.dimensiTarget || []).forEach(dk => {
          const dm = dimMap[dk];
          const candidates = [dk, dm && dm.nama, dm && dm.singkat].filter(Boolean).map(s => s.toLowerCase());
          const i = hdr.findIndex(h => candidates.indexOf(h.toLowerCase()) >= 0);
          if (i >= 0) dimIdx[dk] = i;
        });
        if (!Object.keys(dimIdx).length) {
          return toast('Kolom dimensi kegiatan (' + (keg.dimensiTarget || []).join(', ') + ') tidak ditemukan pada file Excel.', false);
        }
        const rowMap = {};
        rawRows.slice(1).forEach(r => {
          const nis = String(r[nisIdx] || '').trim();
          if (nis) rowMap[nis] = r;
        });
        let applied = 0, invalidScaleCount = 0;
        $$('#k-table tr[data-nis]').forEach(tr => {
          const r = rowMap[tr.dataset.nis];
          if (!r) return;
          Object.keys(dimIdx).forEach(dk => {
            const rawV = String(r[dimIdx[dk]] || '').trim();
            const val = normalizeKokurikulerScaleClient(rawV);
            const sel = tr.querySelector('.k-dim-val[data-dim="' + dk + '"]');
            if (sel) {
              if (!rawV || val) sel.value = val || '';
              else invalidScaleCount++;
            }
          });
          applied++;
        });
        draftTouch('kokurikuler');
        if ($('#k-excel')) $('#k-excel').value = '';
        const warnMsg = invalidScaleCount ? ' (' + invalidScaleCount + ' sel skala tidak valid diabaikan).' : '';
        safeMsg('k-score-status', applied + ' baris siswa diterapkan dari Excel.' + warnMsg + ' Klik Simpan Nilai Kokurikuler untuk menyimpan.', true);
      } catch (err) { toast('Gagal membaca Excel: ' + err.message, false); }
    };
    reader.readAsArrayBuffer(file);
  }
  async function saveKokurikulerNilai(button) {
    if (!isKokWalas()) return toast('Hanya Wali Kelas yang dapat mengisi nilai Kokurikuler.', false);
    const kelas = $('#k-kelas')?.value || '', semester = $('#k-sem')?.value || '', tahunAjaran = $('#k-thn')?.value || '';
    const keg = getActiveKokurikulerActivity();
    if (!kelas || !semester || !tahunAjaran || !keg) return toast('Pilih kelas dan kegiatan kokurikuler.', false);
    const rows = $$('#k-table tr[data-nis]').map(tr => {
      const dimensiNilai = {};
      tr.querySelectorAll('.k-dim-val').forEach(sel => {
        if (sel.value) dimensiNilai[sel.dataset.dim] = sel.value;
      });
      return {
        nis: tr.dataset.nis,
        dimensiNilai: dimensiNilai
      };
    });
    if (!rows.length) return toast('Belum ada siswa untuk disimpan.', false);
    setBusy(button || $('[data-action="saveKokurikulerNilai"]'), true, 'Menyimpan…');
    try {
      const res = await api('saveKokurikulerNilai', { kelas, semester, tahunAjaran, kegiatanId: keg.id, rows });
      WORKBENCH_CACHE = null;
      await loadKokurikuler(keg.id);
      safeMsg('k-score-status', (res.saved || rows.length) + ' siswa nilai kokurikuler tersimpan.', true);
      draftCommitSaved('kokurikuler');
    } catch (e) { safeMsg('k-score-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveKokurikulerNilai"]'), false); }
  }

  // ------------------------------------------------------------ Nilai view tab
  async function switchNilaiView(mode) {
    const isManual=mode==='m';
    // Pindah tab berarti tinggalkan tabel — konfirmasi dulu bila ada perubahan belum disimpan.
    if(gradeDirty && !isManual && !pendingSave){
      const ok = await confirmBar('Ada nilai yang belum disimpan. Tetap pindah ke tab Upload Excel?');
      if(!ok) return;
    }
    const manual=$('#view-manual'),upload=$('#view-upload');
    manual.classList.toggle('hidden',!isManual); upload.classList.toggle('hidden',isManual);
    const btnM=$('#btn-m'),btnU=$('#btn-u');
    // gaya tab ditentukan CSS lewat aria-selected — className tetap 'tab'
    btnM.setAttribute('aria-selected',String(isManual)); btnU.setAttribute('aria-selected',String(!isManual));
    scheduleTabSync();
  }

  function createCollapsibleDoneSection(doneCount, labels, buildRowFn, doneItems, startExpanded, onToggle) {
    const wrap = document.createElement('div');
    wrap.className = 'status-done-wrap';
    let expanded = !!startExpanded;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wb-done-toggle status-done-toggle';
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    const icon = document.createElement('i');
    icon.className = 'fas fa-chevron-right';
    icon.setAttribute('aria-hidden', 'true');
    const dot = document.createElement('span');
    dot.className = 'wb-dot wb-dot--done';
    dot.setAttribute('aria-hidden', 'true');
    const txt = document.createElement('span');
    txt.textContent = (expanded ? labels.hide : labels.show) + ' (' + doneCount + ')';
    btn.append(icon, dot, txt);

    const listEl = document.createElement('ul');
    listEl.className = 'status-done-list' + (expanded ? '' : ' hidden');
    doneItems.forEach(item => listEl.appendChild(buildRowFn(item)));

    const setState = (next) => {
      expanded = !!next;
      btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
      listEl.classList.toggle('hidden', !expanded);
      txt.textContent = (expanded ? labels.hide : labels.show) + ' (' + doneCount + ')';
    };
    btn._setDoneExpanded = setState;
    btn.onclick = () => {
      setState(!expanded);
      if (typeof onToggle === 'function') onToggle(expanded);
    };
    wrap.append(btn, listEl);
    return wrap;
  }
  function updateStatusDoneAllToolbar(totalDone) {
    const bar = $('#s-done-toolbar'), btn = $('#btn-s-toggle-all'), lbl = $('#s-done-all-label');
    if (!bar || !btn || !lbl) return;
    if (!totalDone) {
      bar.classList.add('hidden');
      STATUS_SHOW_DONE_ALL = false;
      return;
    }
    const btns = $$('#s-area .status-done-toggle');
    const allOpen = btns.length > 0 && btns.every(b => b.getAttribute('aria-expanded') === 'true');
    STATUS_SHOW_DONE_ALL = allOpen;
    bar.classList.remove('hidden');
    btn.setAttribute('aria-expanded', allOpen ? 'true' : 'false');
    lbl.textContent = (allOpen ? 'Minimize Semua Lengkap (' : 'Lihat Semua Lengkap (') + totalDone + ')';
  }
  function toggleAllStatusDone() {
    const btns = $$('#s-area .status-done-toggle');
    if (!btns.length) return;
    const next = !btns.every(b => b.getAttribute('aria-expanded') === 'true');
    btns.forEach(b => { if (typeof b._setDoneExpanded === 'function') b._setDoneExpanded(next); });
    const totalDone = btns.reduce((acc, b) => acc + (b.nextElementSibling ? b.nextElementSibling.children.length : 0), 0);
    updateStatusDoneAllToolbar(totalDone);
  }
  function buildStatusRowElement(item, activePhase) {
    const li = document.createElement('li'); li.className = 'status-row';
    const name = document.createElement('span'); name.className = 'name'; name.textContent = item.mapel;
    const right = document.createElement('div'); right.style.cssText = 'display:flex;align-items:center;gap:.45rem';
    const badge = document.createElement('span');
    // 3-kondisi (Tahap 10): Sebagian = sebagian siswa sudah terisi → kuning.
    badge.className = 'badge ' + (item.status === 'Lengkap' ? 'badge-ok' : item.status === 'Sebagian' ? 'badge-warn' : 'badge-neutral');
    badge.textContent = item.status;
    const detail = document.createElement('span');
    detail.className = 'mono text-meta';
    const itemPhase = item.fase || activePhase;
    detail.textContent = (itemPhase === 'sas' ? 'SAS ' : 'STS ') + (item.terisi ?? 0) + '/' + (item.total ?? 0);
    if (item.stsTerisi !== undefined && item.sasTerisi !== undefined) {
      detail.title = 'STS: ' + item.stsTerisi + '/' + (item.total ?? 0) + ' · SAS: ' + item.sasTerisi + '/' + (item.total ?? 0);
    }
    right.appendChild(badge); right.appendChild(detail);
    li.appendChild(name); li.appendChild(right);
    return li;
  }
  // ------------------------------------------------------------ Status
  async function loadStatus(button) {
    const semester=$('#s-sem').value,tahunAjaran=$('#s-thn').value;
    if(!semester||!tahunAjaran) return toast('Pilih semester dan tahun.',false);
    setBusy(button||$('[data-action="loadStatus"]'),true,'Memuat…');
    const stArea = $('#s-area');
    if (stArea && !stArea.children.length) stArea.innerHTML = buildSkeletonHtml('cards', 4);
    try {
      const data=await api('getUploadStatus',{semester,tahunAjaran});
      const area=$('#s-area'); area.replaceChildren();
      const classes=Object.keys(data||{}).sort((a,b)=>{
        const ra=workbenchClassRank(a), rb=workbenchClassRank(b);
        return ra!==rb ? ra-rb : String(a).localeCompare(String(b),'id',{numeric:true,sensitivity:'base'});
      });
      if(!classes.length) {
        updateStatusDoneAllToolbar(0);
        area.textContent='Belum ada data status untuk periode ini.';
        return;
      }
      const aktif = (DATA.periode || {}).aktif;
      const isCurrentPer = !!(aktif && String(aktif.semester) === String(semester) && String(aktif.tahunAjaran) === String(tahunAjaran));
      const firstRow = classes.map(k => (data[k] || [])[0]).find(Boolean);
      const activePhase = (firstRow && firstRow.fase) || (isCurrentPer ? ((DATA.faseAktif && DATA.faseAktif.phase) || 'sts') : 'sas');
      const hintEl = $('#s-hint');
      if (hintEl) hintEl.textContent = 'Kelengkapan nilai ' + (activePhase === 'sas' ? 'SAS (Akhir Semester)' : 'STS (Tengah Semester)') + ' per kelas';
      let totalDoneAcrossClasses = 0;
      classes.forEach((k, idx)=>{
        const card=document.createElement('div');card.className='status-card';
        card.style.animationDelay = (idx * 40) + 'ms';
        const title=document.createElement('div');title.className='status-card-head';
        const label=document.createElement('span');label.textContent='Kelas '+k;title.appendChild(label);
        const items=(data[k]||[]);
        const completed = items.filter(x => x.status === 'Lengkap');
        const incomplete = items.filter(x => x.status !== 'Lengkap');
        const total=items.length, lengkap=completed.length;
        totalDoneAcrossClasses += lengkap;
        const pct=document.createElement('span');pct.className='badge '+(lengkap===total&&total?'badge-ok':lengkap?'badge-warn':'badge-bad');
        pct.textContent=lengkap+'/'+total;title.appendChild(pct);
        card.appendChild(title);
        if (incomplete.length) {
          const ul=document.createElement('ul');
          incomplete.forEach(item => ul.appendChild(buildStatusRowElement(item, activePhase)));
          card.appendChild(ul);
        } else if (completed.length) {
          const allOk = document.createElement('div');
          allOk.className = 'status-all-done';
          allOk.innerHTML = '<i class="fas fa-check-circle" aria-hidden="true"></i><span>Semua mata pelajaran di kelas ini sudah lengkap</span>';
          card.appendChild(allOk);
        }
        if (completed.length) {
          card.appendChild(createCollapsibleDoneSection(
            completed.length,
            { show: 'Lihat Lengkap', hide: 'Sembunyikan Lengkap' },
            item => buildStatusRowElement(item, activePhase),
            completed,
            STATUS_SHOW_DONE_ALL,
            () => updateStatusDoneAllToolbar(totalDoneAcrossClasses)
          ));
        }
        area.appendChild(card);
      });
      updateStatusDoneAllToolbar(totalDoneAcrossClasses);
    } catch(e) { updateStatusDoneAllToolbar(0); $('#s-area').textContent=e.message; }
    finally { setBusy(button||$('[data-action="loadStatus"]'),false); }
  }

  // ------------------------------------------------------------ Reports/PDF
  async function loadSiswa(k) {
    const seq = ++siswaListSeq;
    if(!k) { setOptions($('#r-siswa'),[]); return; }
    try { const data=await api('getSiswaByKelas',{kelas:k}); if (seq !== siswaListSeq) return; setOptions($('#r-siswa'),data.map(s=>[s.nis,s.nama]),false); }
    catch(e) { if (seq === siswaListSeq) toast(e.message,false); }
  }
  function appendRaporExtraPreview(area, d) {
    const box = document.createElement('div');
    box.className = 'callout mb-4';
    const sek = (d.meta && d.meta.sekolah) || {};
    const kokEnabled = sek.enableKokurikuler !== undefined ? (sek.enableKokurikuler !== 'false') : isKokurikulerEnabled();
    const sikapEnabled = sek.enablePenilaianSikap !== undefined ? (sek.enablePenilaianSikap !== 'false') : isSikapEnabled();
    const abs = d.absensi || { s: 0, i: 0, a: 0 };
    const eks = (d.ekstrakurikuler || []).map(e => e.nama + ' (' + e.nilai + (e.deskripsi ? ': ' + e.deskripsi : '') + ')').join('; ') || '-';
    const kok = kokEnabled ? (d.kokurikulerNarasi || (d.kokurikuler || []).map(k => k.narasi || k.deskripsi || k.ringkasanDimensi || '').filter(Boolean).join(' ') || '') : '';
    const cat = d.catatanWali || {};
    const lines = [
      'Absensi — Sakit: ' + abs.s + ' · Izin: ' + abs.i + ' · Tanpa Keterangan: ' + abs.a,
      'Ekstrakurikuler: ' + eks
    ];
    if (kok) lines.push('Kokurikuler: ' + kok);
    if (sikapEnabled && (cat.spiritual || cat.sosial)) lines.push('Sikap — Spiritual: ' + (cat.spiritual || '-') + ' · Sosial: ' + (cat.sosial || '-'));
    if (cat.catatan) lines.push('Catatan Wali: ' + cat.catatan);
    if (cat.keputusan) lines.push('Keputusan Akhir Tahun: ' + cat.keputusan);
    const tgl = (d.meta && d.meta.tanggalRapor) || '';
    if (tgl || sek.kepalaSekolah) {
      lines.push('Penerbitan Rapor: ' + (sek.kotaTerbit ? sek.kotaTerbit + ', ' : '') + (tgl || '-') + (sek.kepalaSekolah ? ' · Kepsek: ' + sek.kepalaSekolah : ''));
    }
    lines.forEach((line, idx) => {
      if (idx > 0) box.appendChild(document.createElement('br'));
      box.appendChild(document.createTextNode(line));
    });
    area.appendChild(box);
  }
  function buildPrintKopHtml(sek, headline, subline) {
    const alamatLine = (sek.alamatSekolah || 'Jl. Sarirogo, Sidoarjo') + (sek.npsn ? ' · NPSN: ' + sek.npsn : '');
    return '<header class="r-print-kop">'
      + '<img src="assets/logo-dafi.png" alt="" class="r-print-logo" onerror="this.style.display=\'none\'">'
      + '<div class="r-print-kop-text">'
      + '<div class="r-print-yayasan">Laporan Hasil Belajar Peserta Didik</div>'
      + '<div class="r-print-sekolah">' + esc(sek.namaSekolah || 'SMPIT Darul Fikri Sidoarjo') + '</div>'
      + '<div class="r-print-alamat">' + esc(alamatLine) + '</div>'
      + '</div></header>'
      + '<div class="r-print-heading"><h1>' + esc(headline) + '</h1><p>' + esc(subline) + '</p></div>';
  }
  function inferFaseFromKelas(kelas) {
    const k = String(kelas || '').trim().toUpperCase();
    if (/^XII\b/.test(k) || /^XI\b/.test(k)) return 'F';
    if (/^X\b/.test(k)) return 'E';
    if (/^(VII|VIII|IX)\b/.test(k)) return 'D';
    return 'D';
  }
  /**
   * Blok Kokurikuler pada pratinjau/cetak HTML rapor.
   *
   * Server sudah mengirim `kokurikulerNarasi` (satu paragraf gabungan seluruh
   * kegiatan). Bila ada, itu yang dipakai — sama persis dengan {{Kokurikuler}}
   * pada PDF. Jalur lama (rincian per dimensi) hanya berlaku untuk data arsip
   * yang belum punya narasi.
   */
  function buildKokurikulerProseHtml(kokList, dimMap, narasi, sekolahSettings) {
    if (!kokList || !kokList.length) return '';
    const paragraph = String(narasi || kokList[0] && kokList[0].narasi || '').trim();
    if (paragraph) {
      return '<div class="r-sampel-box">'
        + '<div class="r-sampel-box-head">Kokurikuler</div>'
        + '<div class="r-sampel-box-body r-sampel-box-body--kok">' + esc(paragraph) + '</div></div>';
    }
    const blocks = kokList.map(k => {
      const dn = k.dimensiNilai || {};
      const keys = (k.dimensiTarget && k.dimensiTarget.length ? k.dimensiTarget : Object.keys(dn)).filter(dk => !!dn[dk]);
      const judulTema = esc(k.judul) + (k.tema ? ' (' + esc(k.tema) + ')' : '');
      let out = '<div style="margin-bottom:6px">Pada semester ini melalui kegiatan kokurikuler <strong>' + judulTema + '</strong>, ananda menunjukkan:';
      if (keys.length) {
        keys.forEach(dk => {
          const dName = (dimMap[dk] && dimMap[dk].nama) || (dimMap[dk] && dimMap[dk].singkat) || dk;
          const scLabel = kokurikulerScaleLabelClient(normalizeKokurikulerScaleClient(dn[dk], sekolahSettings), sekolahSettings);
          out += '<div style="margin-top:2px">Pada dimensi ' + esc(String(dName).toLowerCase()) + ' &ndash; ananda <strong>' + esc(scLabel) + '</strong> dalam capaian kompetensi program kokurikuler ini.</div>';
        });
      }
      const normDesc = String(k.deskripsi || '').trim();
      const isAutoNarasi = /^Pada kegiatan kokurikuler /i.test(normDesc) || /^Pada kegiatan .+, ananda menunjukkan capaian/i.test(normDesc) || /^Pada semester ini, dalam kegiatan /i.test(normDesc);
      if (normDesc && (!keys.length || !isAutoNarasi)) {
        out += '<div style="margin-top:3px">' + esc(normDesc) + '</div>';
      }
      return out + '</div>';
    });
    return '<div class="r-sampel-box">'
      + '<div class="r-sampel-box-head">Kokurikuler</div>'
      + '<div class="r-sampel-box-body r-sampel-box-body--kok">' + blocks.join('') + '</div></div>';
  }
  function raporMapelOrderIndex(kodeMapel, namaMapel) {
    const k = String(kodeMapel || '').trim().toUpperCase();
    const codeIdx = {
      PAI: 0, PP: 1, PPKN: 1, PKN: 1, BIND: 2, BIN: 2, MTK: 3, MAT: 3,
      IPA: 4, IPS: 5, BING: 6, BIG: 6, PJOK: 7, TIK: 8, INF: 8,
      PKY: 9, PRAKARYA: 9, BJW: 10, BTQ: 11, BARB: 12, ARB: 12
    };
    if (Object.prototype.hasOwnProperty.call(codeIdx, k)) return codeIdx[k];
    const norm = String(namaMapel || '').toLowerCase()
      .replace(/muatan lokal\s*:\s*/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!norm) return 999;
    if (norm.startsWith('pendidikan agama islam') || norm === 'pai') return 0;
    if (norm.startsWith('pendidikan pancasila') || norm === 'ppkn' || norm === 'pkn') return 1;
    if (norm.startsWith('bahasa indonesia')) return 2;
    if (norm.startsWith('matematika')) return 3;
    if (norm.startsWith('ilmu pengetahuan alam') || norm === 'ipa') return 4;
    if (norm.startsWith('ilmu pengetahuan sosial') || norm === 'ips') return 5;
    if (norm.startsWith('bahasa inggris')) return 6;
    if (norm.startsWith('pendidikan jasmani') || norm.includes('olah raga') || norm === 'pjok') return 7;
    if (norm.startsWith('informatika') || norm === 'tik') return 8;
    if (norm.startsWith('prakarya')) return 9;
    if (norm.includes('bahasa jawa')) return 10;
    if (norm.startsWith('baca tulis al') || norm === 'btq') return 11;
    if (norm.startsWith('bahasa arab')) return 12;
    return 999;
  }
  function sortRaportNilaiList(list) {
    return (list || []).slice().sort((a, b) => {
      const ia = raporMapelOrderIndex(a && a.kodeMapel, a && a.mapel);
      const ib = raporMapelOrderIndex(b && b.kodeMapel, b && b.mapel);
      if (ia !== ib) return ia - ib;
      return String((a && a.mapel) || '').localeCompare(String((b && b.mapel) || ''), 'id');
    });
  }
  function formatSampelSemester(sem, kelas) {
    const s = String(sem || '').trim().toLowerCase();
    const isGanjil = (s === 'ganjil' || s === '1');
    const isGenap = (s === 'genap' || s === '2');
    if (!isGanjil && !isGenap) return String(sem || '-');
    const k = String(kelas || '').trim().toUpperCase();
    let gradeIdx = 0; // 0 = VII/X (1-2), 1 = VIII/XI (3-4), 2 = IX/XII (5-6)
    if (/^(?:KELAS\s*)?(XII|12|IX|9)(?:$|[\s\-_./A-Z])/.test(k) || /\b(XII|12|IX|9)\b/.test(k)) gradeIdx = 2;
    else if (/^(?:KELAS\s*)?(XI|11|VIII|8)(?:$|[\s\-_./A-Z])/.test(k) || /\b(XI|11|VIII|8)\b/.test(k)) gradeIdx = 1;
    const words = { 1: 'satu', 2: 'dua', 3: 'tiga', 4: 'empat', 5: 'lima', 6: 'enam' };
    const num = gradeIdx * 2 + (isGanjil ? 1 : 2);
    return num + ' (' + (words[num] || '') + ')';
  }
  /** Format nama pejabat/guru menjadi kapital di awal kata, dengan gelar setelah koma rapi. */
  function formatPersonNameTitleCase(raw) {
    const s = String(raw === undefined || raw === null ? '' : raw).trim().replace(/\s+/g, ' ');
    if (!s || /^[.\-]+$/.test(s)) return s;
    const capDotToken = tok => tok.split('.').map(part => {
      if (!part) return '';
      return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
    }).join('.');
    return s.split(',').map((seg, segIdx) => {
      const clean = seg.trim();
      if (!clean) return '';
      return clean.split(' ').map(w => {
        if (!w) return '';
        if (segIdx > 0 || w.includes('.')) {
          return /[a-z]/.test(w) && /[A-Z]/.test(w) ? w : capDotToken(w);
        }
        return w.split(/(['-])/).map(part => {
          if (part === "'" || part === '-' || !part) return part;
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        }).join('');
      }).join(' ');
    }).filter(Boolean).join(', ');
  }
  function buildRaportSheetHtml(d) {
    const sek = (d.meta && d.meta.sekolah) || {};
    const siswa = d.siswa || {};
    const abs = d.absensi || { s: 0, i: 0, a: 0 };
    const cat = d.catatanWali || {};
    const bobot = (d.meta && d.meta.bobot) || {};
    const isSts = String((d.meta && d.meta.jenis) || '') === 'Tengah Semester';
    const hasProyek = bobot.mode === 'CUSTOM' && Number(bobot.proyek || 0) > 0;
    const tgl = (d.meta && d.meta.tanggalRapor) || '....................';
    const kota = sek.kotaTerbit || 'Sidoarjo';
    const fase = inferFaseFromKelas(siswa.kelas || '');
    const docHeading = isSts ? 'LAPORAN HASIL BELAJAR TENGAH SEMESTER' : 'LAPORAN HASIL BELAJAR';

    const repeatHeader = '<thead class="r-sampel-repeat-head"><tr><td>'
      + '<div class="r-sampel-meta">'
      + '<table>'
      + '<tr><td class="lbl">Nama Murid</td><td class="sep">:</td><td class="val val-bold">' + esc(siswa.nama || '') + '</td></tr>'
      + '<tr><td class="lbl">NISN</td><td class="sep">:</td><td class="val">' + esc(siswa.nisn || siswa.nis || '-') + '</td></tr>'
      + '<tr><td class="lbl">Sekolah</td><td class="sep">:</td><td class="val">' + esc(sek.namaSekolah || 'SMPIT Darul Fikri Sidoarjo') + '</td></tr>'
      + '<tr><td class="lbl">Alamat</td><td class="sep">:</td><td class="val">' + esc(sek.alamatSekolah || 'Sarirogo, RT.14, RW.03, Sidoarjo') + '</td></tr>'
      + '</table>'
      + '<table class="r-meta-right">'
      + '<tr><td class="lbl">Kelas</td><td class="sep">:</td><td class="val">' + esc(siswa.kelas || '') + '</td></tr>'
      + '<tr><td class="lbl">Fase</td><td class="sep">:</td><td class="val">' + esc(fase) + '</td></tr>'
      + '<tr><td class="lbl">Semester</td><td class="sep">:</td><td class="val">' + esc(formatSampelSemester(d.meta && d.meta.sem, siswa.kelas)) + '</td></tr>'
      + '<tr><td class="lbl">Tahun Ajaran</td><td class="sep">:</td><td class="val">' + esc((d.meta && d.meta.thn) || '') + '</td></tr>'
      + '</table></div></td></tr></thead>';

    const sortedNilai = sortRaportNilaiList(d.nilai);
    let nilaiHtml = '';
    if (isSts) {
      nilaiHtml = '<table class="r-sampel-table"><thead><tr>'
        + '<th style="width:32px">No</th><th>Mata Pelajaran</th><th style="width:52px">Rata UH</th>'
        + (hasProyek ? '<th style="width:52px">Proyek</th>' : '')
        + '<th style="width:48px">STS</th><th style="width:60px">Nilai<br>Akhir</th><th>Capaian Kompetensi Tengah Semester</th>'
        + '</tr></thead><tbody>';
      sortedNilai.forEach((n, i) => {
        nilaiHtml += '<tr><td class="r-tc">' + (i + 1) + '</td><td>' + esc(n.mapel) + '</td>'
          + '<td class="r-tc">' + esc(n.rataUh ?? '-') + '</td>'
          + (hasProyek ? '<td class="r-tc">' + esc(n.proyek ?? '-') + '</td>' : '')
          + '<td class="r-tc">' + esc(n.sts ?? '-') + '</td>'
          + '<td class="r-tc">' + esc(n.nilai ?? '-') + '</td>'
          + '<td class="r-cap r-cap--kompetensi">' + esc(n.capaian || '') + '</td></tr>';
      });
      if (!sortedNilai.length) nilaiHtml += '<tr><td colspan="' + (hasProyek ? 7 : 6) + '" class="r-tc">Belum ada nilai tersimpan.</td></tr>';
      nilaiHtml += '</tbody></table>';
    } else {
      nilaiHtml = '<table class="r-sampel-table"><thead><tr>'
        + '<th style="width:34px">No</th><th style="width:184px">Mata Pelajaran</th><th style="width:66px">Nilai<br>Akhir</th><th>Capaian Kompetensi</th>'
        + '</tr></thead><tbody>';
      sortedNilai.forEach((n, i) => {
        nilaiHtml += '<tr><td class="r-tc">' + (i + 1) + '</td><td>' + esc(n.mapel) + '</td>'
          + '<td class="r-tc">' + esc(n.nilai ?? '-') + '</td>'
          + '<td class="r-cap r-cap--kompetensi">' + esc(n.capaian || '') + '</td></tr>';
      });
      if (!sortedNilai.length) nilaiHtml += '<tr><td colspan="4" class="r-tc">Belum ada nilai tersimpan.</td></tr>';
      nilaiHtml += '</tbody></table>';
    }

    const dimMap = DIMENSI_PROFIL_DEFAULT.reduce((m, x) => { m[x.kode] = x; return m; }, {});
    const kokAllowed = sek.enableKokurikuler !== undefined ? (sek.enableKokurikuler !== 'false') : isKokurikulerEnabled();
    const kokHtml = kokAllowed ? buildKokurikulerProseHtml(d.kokurikuler || [], dimMap, d.kokurikulerNarasi, sek) : '';

    const predLabel = p => p === 'A' ? 'Sangat baik' : p === 'B' ? 'Baik' : p === 'C' ? 'Cukup' : (p || '--');
    let eksHtml = '';
    const eksList = d.ekstrakurikuler || [];
    if (!isSts || eksList.length) {
      eksHtml = '<table class="r-sampel-table"><thead><tr>'
        + '<th style="width:32px">No</th><th colspan="2" style="width:230px">Ekstrakurikuler</th><th>Keterangan</th>'
        + '</tr></thead><tbody>';
      const minRows = Math.max(2, eksList.length);
      for (let i = 0; i < minRows; i++) {
        const ex = eksList[i];
        if (ex) {
          eksHtml += '<tr><td class="r-tc">' + (i + 1) + '</td><td style="width:146px">' + esc(ex.nama) + '</td>'
            + '<td class="r-tc" style="width:84px">' + esc(predLabel(ex.nilai)) + '</td>'
            + '<td class="r-cap">' + esc(ex.deskripsi || ('Mengikuti kegiatan ' + ex.nama + ' dengan predikat ' + predLabel(ex.nilai) + '.')) + '</td></tr>';
        } else {
          eksHtml += '<tr><td class="r-tc">' + (i + 1) + '</td><td style="width:146px">--</td><td class="r-tc" style="width:84px">--</td><td class="r-tc">--</td></tr>';
        }
      }
      eksHtml += '</tbody></table>';
    }

    const sikapAllowed = sek.enablePenilaianSikap !== undefined ? (sek.enablePenilaianSikap !== 'false') : isSikapEnabled();
    const absFmt = v => (Number(v) > 0 ? (String(v) + ' hari') : '--');
    const absSplitHtml = '<div class="r-sampel-split">'
      + '<table class="r-sampel-table" style="margin-bottom:0"><thead><tr><th colspan="2">Ketidakhadiran</th></tr></thead><tbody>'
      + '<tr><td style="width:68%">Sakit</td><td class="r-tc">' + esc(absFmt(abs.s)) + '</td></tr>'
      + '<tr><td>Ijin</td><td class="r-tc">' + esc(absFmt(abs.i)) + '</td></tr>'
      + '<tr><td>Tanpa Keterangan</td><td class="r-tc">' + esc(absFmt(abs.a)) + '</td></tr>'
      + '</tbody></table>'
      + '<div class="r-sampel-box" style="margin-bottom:0">'
      + '<div class="r-sampel-box-head">Catatan Wali Kelas</div>'
      + '<div class="r-sampel-box-body r-sampel-box-body--catatan r-sampel-box-body--center"><div>' + esc(cat.catatan || '-') + '</div>'
      + (sikapAllowed && (cat.spiritual || cat.sosial) ? '<div style="margin-top:4px;font-size:8pt;color:#374151">Sikap Spiritual: ' + esc(cat.spiritual || '-') + ' · Sosial: ' + esc(cat.sosial || '-') + '</div>' : '')
      + '</div></div></div>';

    const isIx = /^(IX|XII)\b/i.test(String(siswa.kelas || '').trim());
    const kepPrefix = isIx ? 'Keterangan Kelulusan: ' : 'Keterangan Kenaikan Kelas: ';
    const kepHtml = (!isSts && cat.keputusan)
      ? '<div class="r-sampel-kenaikan">' + esc(kepPrefix + cat.keputusan) + '</div>'
      : '';

    const tanggapanHtml = '<div class="r-sampel-box">'
      + '<div class="r-sampel-box-head">Tanggapan Orang Tua/ Wali Murid</div>'
      + '<div class="r-sampel-box-body r-sampel-box-body--tanggapan"></div></div>';

    const nipTxt = String(sek.nipKepala || '').trim();
    const waliNameTxt = formatPersonNameTitleCase(d.waliKelas || '') || '.........................';
    const kepsekNameTxt = formatPersonNameTitleCase(sek.kepalaSekolah || '') || '.........................';
    const sigBlock = isSts
      ? '<footer class="r-sampel-ttd two-col">'
        + '<div class="r-sampel-ttd-col"><div><br>Orang Tua Murid,</div><div class="r-sampel-ttd-sign">. . . . . . . . . . . . . . . . . . . . .</div></div>'
        + '<div class="r-sampel-ttd-col"><div>' + esc(kota) + ', ' + esc(tgl) + '<br>Wali kelas,</div>'
        + '<div class="r-sampel-ttd-sign"><span class="r-sampel-ttd-name r-sig-name">' + esc(waliNameTxt) + '</span><span class="r-sig-dot">. . . . . . . . . . . . . . . . . . . . .</span></div></div>'
        + '</footer>'
      : '<footer class="r-sampel-ttd">'
        + '<div class="r-sampel-ttd-col"><div><br>Orang Tua Murid,</div><div class="r-sampel-ttd-sign">. . . . . . . . . . . . . . . . . . . . .</div></div>'
        + '<div class="r-sampel-ttd-col"><div><br>Kepala Sekolah,</div>'
        + '<div class="r-sampel-ttd-sign"><span class="r-sampel-ttd-name r-sig-name">' + esc(kepsekNameTxt) + '</span><span class="r-sig-dot">. . . . . . . . . . . . . . . . . . . . .</span>'
        + (nipTxt ? '<div style="font-size:8.5pt" class="r-sig-name">' + esc(/^(NIP|NIY)/i.test(nipTxt) ? nipTxt : 'NIP. ' + nipTxt) + '</div>' : '')
        + '</div></div>'
        + '<div class="r-sampel-ttd-col"><div>' + esc(kota) + ', ' + esc(tgl) + '<br>Wali kelas,</div>'
        + '<div class="r-sampel-ttd-sign"><span class="r-sampel-ttd-name r-sig-name">' + esc(waliNameTxt) + '</span><span class="r-sig-dot">. . . . . . . . . . . . . . . . . . . . .</span></div></div>'
        + '</footer>';

    const eksBlockHtml = eksHtml ? '<div class="r-sampel-keep">' + eksHtml + '</div>' : '';
    const keepRow = block => block ? ('<tr class="r-sampel-keep-row"><td style="border:0;padding:0">' + block + '</td></tr>') : '';
    const signBlockHtml = '<div class="r-sampel-sign-wrap">' + tanggapanHtml + sigBlock + '</div>';

    return '<article class="r-print-sheet">'
      + '<div class="r-sampel-title">' + esc(docHeading) + '</div>'
      + '<table class="r-sampel-doc">' + repeatHeader + '<tbody>'
      + '<tr><td style="border:0;padding:0">' + nilaiHtml + '</td></tr>'
      + keepRow(kokHtml)
      + keepRow(eksBlockHtml)
      + keepRow(absSplitHtml)
      + keepRow(kepHtml)
      + keepRow(signBlockHtml)
      + '</tbody></table></article>';
  }
  function openHtmlPrintModal(items, { title, sub, withSignature, renderer }) {
    const root = $('#html-print-root'), sheets = $('#html-print-sheets'), ttd = $('#html-print-ttd');
    if (!root || !sheets) return toast('Wadah cetak HTML tidak ditemukan.', false);
    const list = Array.isArray(items) ? items : [items];
    if (!list.length) return toast('Tidak ada data rapor untuk dicetak.', false);
    const renderFn = typeof renderer === 'function' ? renderer : buildRaportSheetHtml;
    sheets.innerHTML = list.map(renderFn).join('');
    if ($('#html-print-title')) $('#html-print-title').textContent = title || 'Pratinjau Cetak Rapor';
    if ($('#html-print-sub')) $('#html-print-sub').textContent = sub || (list.length + ' halaman A4 siap cetak');
    const signed = withSignature !== false;
    if (ttd) ttd.checked = signed;
    root.classList.toggle('sig-hidden', !signed);
    root.classList.remove('hidden');
    // Modal ini aria-modal="true" tapi sebelumnya bisa "ditinggal" dengan Tab
    // ke halaman di belakangnya, dan Escape tidak menutupnya sama sekali.
    openModalFocus(root, () => closeHtmlPrintModal());
  }
  function triggerNativePrint() {
    if (typeof window.print === 'function') window.print();
  }
  function closeHtmlPrintModal() {
    const root = $('#html-print-root');
    if (root) root.classList.add('hidden');
    const sheets = $('#html-print-sheets');
    if (sheets) sheets.replaceChildren();
    closeModalFocus();
  }
  function renderRaportPreviewBody(area, d, isArchive) {
    area.replaceChildren();
    const isSts = String((d.meta && d.meta.jenis) || '') === 'Tengah Semester';
    const bobot = (d.meta && d.meta.bobot) || {};
    const hasProyek = bobot.mode === 'CUSTOM' && Number(bobot.proyek || 0) > 0;
    const summary = document.createElement('div'); summary.className = 'preview-summary';
    const left = document.createElement('div');
    const nm = document.createElement('p'); nm.className = 'who'; nm.textContent = d.siswa.nama;
    const meta = document.createElement('p'); meta.className = 'meta';
    meta.textContent = 'NIS: ' + d.siswa.nis + '  ·  Kelas: ' + d.siswa.kelas + (isArchive ? '  ·  Arsip (hanya baca)' : '');
    left.append(nm, meta);
    const right = document.createElement('div'); right.className = 'period';
    right.textContent = d.meta.sem + ' · ' + d.meta.thn + ' · ' + d.meta.jenis;
    summary.append(left, right); area.appendChild(summary);
    const table = document.createElement('table'); table.className = 'data-table mb-5';
    const header = document.createElement('thead');
    header.innerHTML = isSts
      ? ('<tr><th>Mata Pelajaran</th><th class="center" style="width:5.5rem">Rata UH</th>' + (hasProyek ? '<th class="center" style="width:5.5rem">Proyek</th>' : '') + '<th class="center" style="width:5rem">STS</th><th class="center" style="width:7rem">Nilai Akhir</th><th>Deskripsi Capaian</th></tr>')
      : '<tr><th>Mata Pelajaran</th><th class="center" style="width:8rem">Nilai Akhir</th><th>Deskripsi Capaian</th></tr>';
    const tbody = document.createElement('tbody');
    sortRaportNilaiList(d.nilai).forEach(n => {
      const tr = document.createElement('tr');
      const cols = isSts
        ? [
            { val: n.mapel, cls: 'font-semibold' },
            { val: n.rataUh ?? '-', cls: 'center num-cell' },
            ...(hasProyek ? [{ val: n.proyek ?? '-', cls: 'center num-cell' }] : []),
            { val: n.sts ?? '-', cls: 'center num-cell' },
            { val: n.nilai ?? '-', cls: 'center font-bold text-lg num-cell text-[#E5232B]' },
            { val: n.capaian || '', cls: 'text-xs text-gray-600 leading-relaxed' }
          ]
        : [
            { val: n.mapel, cls: 'font-semibold' },
            { val: n.nilai ?? '-', cls: 'center font-bold text-lg num-cell text-[#E5232B]' },
            { val: n.capaian || '', cls: 'text-xs text-gray-600 leading-relaxed' }
          ];
      cols.forEach(c => {
        const td = document.createElement('td');
        td.className = c.cls;
        td.textContent = c.val;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.append(header, tbody); area.appendChild(table);
    appendRaporExtraPreview(area, d);

    const sign = document.createElement('label'); sign.className = 'sign-check';
    const checkbox = document.createElement('input'); checkbox.type = 'checkbox';
    if (isArchive) checkbox.id = 'ar-ttd';
    else checkbox.id = 'r-ttd';
    checkbox.checked = true;
    const waliDisplay = formatPersonNameTitleCase(d.waliKelas || '');
    sign.append(checkbox, document.createTextNode('Tampilkan nama penandatangan & wali kelas (' + (waliDisplay || '-') + ')'));
    area.appendChild(sign);

    const htmlOne = document.createElement('button'); htmlOne.type = 'button'; htmlOne.className = 'btn-primary btn-block';
    htmlOne.dataset.action = isArchive ? 'archivePrintHtmlRapor' : 'printHtmlRapor';
    htmlOne.innerHTML = '<i class="fas fa-print mr-2" aria-hidden="true"></i> Cetak / Simpan PDF (HTML A4)';
    area.appendChild(htmlOne);

    if (!BULK_PRINT_HIDDEN) {
      const htmlAll = document.createElement('button'); htmlAll.type = 'button'; htmlAll.className = 'btn-secondary btn-block mt-3';
      htmlAll.dataset.action = isArchive ? 'archiveBulkPrintHtmlRapor' : 'bulkPrintHtmlRapor';
      htmlAll.innerHTML = '<i class="fas fa-layer-group mr-2" aria-hidden="true"></i> Cetak Semua Rapor HTML Kelas ' + esc(d.siswa.kelas) + ' (1 Klik)';
      area.appendChild(htmlAll);
    }

    if (!GOOGLE_DOCS_TEMPLATE_HIDDEN) {
      const legacyWrap = document.createElement('details'); legacyWrap.className = 'mt-4 text-xs text-gray-500';
      const sum = document.createElement('summary'); sum.className = 'cursor-pointer font-semibold'; sum.textContent = 'Opsi Cadangan: Simpan ke Google Docs / Drive PDF';
      const legBtns = document.createElement('div'); legBtns.className = 'flex flex-col sm:flex-row gap-2 mt-2';
      const one = document.createElement('button'); one.type = 'button'; one.className = 'btn-secondary flex-1';
      one.dataset.action = isArchive ? 'archivePrint' : 'doPrint';
      one.innerHTML = '<i class="fas fa-file-pdf mr-1.5" aria-hidden="true"></i> Buat PDF Drive (1 Siswa)';
      const all = document.createElement('button'); all.type = 'button'; all.className = 'btn-secondary flex-1';
      all.dataset.action = isArchive ? 'archiveBulkPrint' : 'bulkPrint';
      all.innerHTML = '<i class="fas fa-copy mr-1.5" aria-hidden="true"></i> Buat PDF Drive Sekelas';
      legBtns.append(one, all);
      legacyWrap.append(sum, legBtns);
      area.appendChild(legacyWrap);
    }
    area.classList.remove('hidden');
  }
  async function previewRapor(button) {
    const nis=$('#r-siswa').value,semester=$('#r-sem').value,tahunAjaran=$('#r-thn').value,jenisRapor=$('#r-jenis').value;
    if(!nis||!semester||!tahunAjaran) return toast('Lengkapi kelas, siswa, semester, dan tahun.',false);
    const seq = ++raporPreviewSeq;
    setBusy(button||$('[data-action="previewRapor"]'),true,'Mengambil preview…');
    try {
      const d=await api('getRaportData',{nis,semester,tahunAjaran,jenisRapor});
      if (seq !== raporPreviewSeq) return;
      CURRENT_RAPOR_DATA=d;
      renderRaportPreviewBody($('#r-preview'), d, false);
    } catch(e) { if (seq === raporPreviewSeq) toast(e.message,false); }
    finally { setBusy(button||$('[data-action="previewRapor"]'),false); }
  }
  function printHtmlRapor() {
    if (!CURRENT_RAPOR_DATA) return toast('Ambil preview rapor terlebih dahulu.', false);
    const withSignature = $('#r-ttd') ? $('#r-ttd').checked : true;
    openHtmlPrintModal([CURRENT_RAPOR_DATA], {
      title: 'Rapor ' + CURRENT_RAPOR_DATA.siswa.nama,
      sub: CURRENT_RAPOR_DATA.meta.jenis + ' · ' + CURRENT_RAPOR_DATA.meta.sem + ' ' + CURRENT_RAPOR_DATA.meta.thn,
      withSignature
    });
  }
  async function runBulkHtmlPrint(kelas, semester, tahunAjaran, jenisRapor, withSignature, button, statusId) {
    setBusy(button, true, 'Menyiapkan cetak massal…');
    try {
      const res = await api('getBulkRaportData', { kelas, semester, tahunAjaran, jenisRapor }, { timeout: 60000 });
      const items = (res && res.items) || [];
      if (!items.length) return toast('Tidak ada data siswa di kelas ' + kelas + '.', false);
      openHtmlPrintModal(items, {
        title: 'Cetak Massal Rapor Kelas ' + kelas,
        sub: items.length + ' siswa · ' + jenisRapor + ' · ' + semester + ' ' + tahunAjaran,
        withSignature
      });
      if (statusId) safeMsg(statusId, items.length + ' rapor siap dicetak (Ctrl+P / Simpan PDF).', true);
    } catch (e) {
      if (statusId) safeMsg(statusId, e.message, false);
      else toast(e.message, false);
    } finally { setBusy(button, false); }
  }
  async function bulkPrintHtmlRapor(button) {
    const kelas = $('#r-kelas').value, semester = $('#r-sem').value, tahunAjaran = $('#r-thn').value, jenisRapor = $('#r-jenis').value;
    if (!kelas || !semester || !tahunAjaran) return toast('Lengkapi kelas, semester, dan tahun.', false);
    const withSignature = $('#r-ttd') ? $('#r-ttd').checked : true;
    await runBulkHtmlPrint(kelas, semester, tahunAjaran, jenisRapor, withSignature, button || $('[data-action="bulkPrintHtmlRapor"]'), null);
  }
  async function doPrint(button) {
    if(!CURRENT_RAPOR_DATA) return toast('Ambil preview rapor terlebih dahulu.',false);
    const data=CURRENT_RAPOR_DATA;const withSignature=$('#r-ttd').checked;
    setBusy(button||$('[data-action="doPrint"]'),true,'Membuat PDF…');
    try {
      const result=await api('generatePdf',{nis:data.siswa.nis,semester:data.meta.sem,tahunAjaran:data.meta.thn,jenisRapor:data.meta.jenis,withSignature});
      if(!result.url) throw new Error('Server tidak mengembalikan URL PDF.');
      window.open(result.url,'_blank','noopener');
    } catch(e) { toast(e.message,false); }
    finally { setBusy(button||$('[data-action="doPrint"]'),false); }
  }
  function clearPrintResult(targetId) {
    const target = document.getElementById(targetId);
    if (target) target.replaceChildren();
  }
  function makeBulkResultLink(result, targetId) {
    const target = document.getElementById(targetId);
    if (!target) return;
    target.replaceChildren();
    const summary = document.createElement('span');
    summary.textContent = result.generated + ' berhasil, ' + result.failed + ' gagal.';
    target.appendChild(summary);
    if (result.url) {
      const link = document.createElement('a');
      link.href = result.url; link.target = '_blank'; link.rel = 'noopener';
      link.className = 'btn-secondary inline-flex mt-2';
      link.textContent = 'Buka Folder Hasil Cetak';
      target.appendChild(link);
    }
    if (result.errors && result.errors.length) {
      const details = document.createElement('details');
      details.className = 'mt-2';
      const heading = document.createElement('summary');
      heading.textContent = 'Lihat rincian siswa gagal';
      const list = document.createElement('ul');
      result.errors.forEach(error => {
        const item = document.createElement('li'); item.textContent = error.nis + ': ' + error.message; list.appendChild(item);
      });
      details.append(heading, list); target.appendChild(details);
    }
  }
  async function sequentialBulkPrint({ kelas, semester, tahunAjaran, jenisRapor, withSignature, students, button, statusId, resultId }) {
    clearPrintResult(resultId);
    const btn = button;
    const errors = [];
    let generated = 0;
    let folderUrl = '';
    setBusy(btn, true, 'Menyiapkan cetak 0/' + students.length + '…');
    try {
      for (let i = 0; i < students.length; i++) {
        const s = students[i];
        const progressLabel = 'Membuat PDF (' + (i + 1) + '/' + students.length + ') — ' + s.nama;
        if (btn) btn.innerHTML = '<i class="fas fa-circle-notch fa-spin" aria-hidden="true"></i> ' + esc(progressLabel);
        if (statusId) safeMsg(statusId, progressLabel + '…', true);
        try {
          const res = await api('generatePdf', { nis: s.nis, semester, tahunAjaran, jenisRapor, withSignature }, { silent: true, timeout: 90000 });
          if (res && res.folderUrl && !folderUrl) folderUrl = res.folderUrl;
          generated++;
        } catch (err) {
          if (err && (err.code === 'AUTH_EXPIRED' || err.code === 'AUTH_REQUIRED')) throw err;
          errors.push({ nis: s.nis, message: String(err.message || err) });
          if (err && (err.code === 'TEMPLATE_NOT_CONFIGURED' || err.code === 'SERVER_CONFIG' || err.code === 'FORBIDDEN' || err.code === 'PERMISSION_DENIED')) break;
        }
      }
      const result = { url: folderUrl, generated, failed: errors.length, errors: errors.slice(0, 20) };
      makeBulkResultLink(result, resultId);
      if (statusId) safeMsg(statusId, result.generated + ' berhasil, ' + result.failed + ' gagal.', result.failed === 0);
      toast(result.generated + ' berhasil, ' + result.failed + ' gagal.', result.failed === 0);
      if (errors.length) console.warn('Kesalahan cetak PDF:', errors);
    } finally {
      setBusy(btn, false);
    }
  }
  async function bulkPrint(button) {
    const kelas=$('#r-kelas').value,semester=$('#r-sem').value,tahunAjaran=$('#r-thn').value,jenisRapor=$('#r-jenis').value;
    if(!kelas||!semester||!tahunAjaran) return toast('Lengkapi kelas, semester, dan tahun.',false);
    clearPrintResult('r-print-result');
    const withSignature=$('#r-ttd') ? $('#r-ttd').checked : false;
    const btn = button || $('[data-action="bulkPrint"]');
    setBusy(btn, true, 'Memuat siswa…');
    let students;
    try {
      students = await api('getSiswaByKelas',{kelas});
    } catch(e) { toast(e.message,false); setBusy(btn, false); return; }
    setBusy(btn, false);
    if(!students || !students.length) return toast('Belum ada siswa pada kelas ' + kelas + '.', false);
    if(!await confirmBar('Akan dibuat '+students.length+' PDF untuk seluruh kelas '+kelas+' (proses bertahap anti-timeout). Lanjutkan?', 'Cetak Semua')) return;
    await sequentialBulkPrint({
      kelas, semester, tahunAjaran, jenisRapor, withSignature, students,
      button: btn,
      statusId: null, resultId: 'r-print-result'
    });
  }

  // ------------------------------------------------- Arsip periode (Tahap 9)
  /** Isi filter halaman Arsip: kelas sesuai scope peran + periode bebas. */
  function archiveOptions() {
    let classes = DATA.kelas || [];
    if (USER.role === 'Wali Kelas' && USER.waliKelasOf) classes = [USER.waliKelasOf];
    const kelas = $('#ar-kelas');
    // Cetak rapor arsip untuk Wali Kelas dan Operator (selaras gerbang server assertReportAccess_).
    $('#ar-print-card')?.classList.toggle('hidden', USER.role !== 'Wali Kelas' && USER.role !== 'Operator');
    if (kelas) {
      setOptions(kelas, classes);
      if (USER.role === 'Wali Kelas' && USER.waliKelasOf) { kelas.value = USER.waliKelasOf; kelas.disabled = true; }
      else kelas.disabled = false;
      // Preselect kelas pertama — konsisten dengan popDrops() halaman input,
      // supaya tab Arsip langsung berisi daftar siswa (bukan pilih manual dulu).
      if (!kelas.value && classes.length) kelas.value = classes[0];
    }
    const tersedia = (DATA.periode || {}).tersedia || [];   // [{semester, tahunAjaran}]
    // Pasangan opsi [sem, tahun] untuk mengisi dropdown (fallback: PERIOD_OPTIONS).
    const pairs = tersedia.map(x => [x.semester, x.tahunAjaran]);
    const free = pairs.length ? pairs : PERIOD_OPTIONS.map(x => [x[0], x[1]]);
    const sem = $('#ar-sem'), thn = $('#ar-thn');
    if (sem) setOptions(sem, [...new Set(free.map(x => x[0]))]);
    if (thn) setOptions(thn, [...new Set(free.map(x => x[1]))]);
    // Default berbeda dari periode aktif bila memungkinkan (arsip = periode lama).
    const aktif = (DATA.periode || {}).aktif;
    if (sem && thn && free.length) {
      const lain = tersedia.find(x => aktif && !(x.semester === aktif.semester && x.tahunAjaran === aktif.tahunAjaran));
      const chosen = lain || tersedia[0];
      if (chosen) { sem.value = chosen.semester; thn.value = chosen.tahunAjaran; }
      if (sem.value && thn.value) return void (kelas && kelas.value && loadArchiveStudents(kelas.value));
      // Tidak ada `tersedia` sama sekali → pakai fallback pertama agar tidak kosong.
      sem.value = sem.value || free[0][0]; thn.value = thn.value || free[0][1];
    }
    if (kelas && kelas.value) loadArchiveStudents(kelas.value);
  }
  /** Daftar siswa untuk cetak rapor arsip (memakai riwayat kelas bila tersedia). */
  async function loadArchiveStudents(kelas) {
    const sel = $('#ar-r-siswa');
    const seq = ++archiveSeq;
    if (!kelas || !sel) { if (sel) setOptions(sel, []); return; }
    const semester = $('#ar-sem')?.value || '', tahunAjaran = $('#ar-thn')?.value || '';
    try {
      const data = await api('getArchiveStudents', { kelas, semester, tahunAjaran });
      if (seq !== archiveSeq) return;
      setOptions(sel, data.map(s => [s.nis, s.nama]), '-Pilih Siswa-');
    } catch (e) { if (seq === archiveSeq) toast(e.message, false); }
  }
  /** Muat tabel nilai arsip (read-only, tanpa satu pun input). */
  async function loadArchive(button) {
    const kelas = $('#ar-kelas').value, semester = $('#ar-sem').value, tahunAjaran = $('#ar-thn').value;
    if (!kelas || !semester || !tahunAjaran) return safeMsg('ar-status', 'Pilih kelas dan periode terlebih dahulu.', false);
    const seq = ++archiveSeq;
    setBusy(button || $('[data-action="loadArchive"]'), true, 'Memuat...');
    try {
      const d = await api('getArchiveNilai', { kelas, semester, tahunAjaran });
      if (seq !== archiveSeq) return;
      CURRENT_ARCHIVE_DATA = d;
      renderArchive(d);
      safeMsg('ar-status', 'Arsip dimuat - ' + d.siswa.length + ' siswa, ' + d.mapel.length + ' mata pelajaran.', true);
      if (kelas) loadArchiveStudents(kelas);
    } catch (e) { if (seq === archiveSeq) safeMsg('ar-status', e.message, false); }
    finally { setBusy(button || $('[data-action="loadArchive"]'), false); }
  }
  function exportArchiveExcel() {
    if (!CURRENT_ARCHIVE_DATA || !CURRENT_ARCHIVE_DATA.siswa || !CURRENT_ARCHIVE_DATA.siswa.length) {
      return toast('Muat arsip nilai terlebih dahulu sebelum mengunduh Excel.', false);
    }
    const d = CURRENT_ARCHIVE_DATA;
    const hasProyek = isProyekEnabled(d.semester, d.tahunAjaran) || d.siswa.some(s => d.mapel.some(m => { const v = s.nilai[m.kode]; return v && v.proyek !== '' && v.proyek !== undefined && v.proyek !== null; }));
    const hdr1 = ['NIS', 'Nama Siswa'];
    d.mapel.forEach(m => {
      hdr1.push(m.nama + ' (UH)', m.nama + ' (STS)', m.nama + ' (SAS)');
      if (hasProyek) hdr1.push(m.nama + ' (Proyek)');
      hdr1.push(m.nama + ' (Akhir)');
    });
    const rows = d.siswa.map(s => {
      const r = [String(s.nis), s.nama];
      d.mapel.forEach(m => {
        const v = s.nilai[m.kode];
        const uhInfo = v ? computeUhInfo([v.uh1, v.uh2, v.uh3, v.uh4, v.uh5]) : { count: 0, avg: 0 };
        const jenis = v && scoreValid(v.sas) ? 'Akhir Semester' : 'Tengah Semester';
        const allowMissingSts = normalizeMapelTampilRapor(m.tampilRapor) === 'SAS';
        const akhir = v ? hitungAkhir([v.uh1, v.uh2, v.uh3, v.uh4, v.uh5, v.sts, jenis === 'Akhir Semester' ? v.sas : ''], d.semester, d.tahunAjaran, v.proyek, allowMissingSts, false) : null;
        r.push(
          uhInfo.count ? (Math.round(uhInfo.avg * 10) / 10) : '-',
          v && v.sts !== '' ? v.sts : '-',
          v && v.sas !== '' ? v.sas : '-'
        );
        if (hasProyek) r.push(v && v.proyek !== '' && v.proyek !== undefined && v.proyek !== null ? v.proyek : '-');
        r.push(akhir === null ? '-' : akhir);
      });
      return r;
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([hdr1, ...rows]), ('Arsip ' + d.kelas).slice(0, 31));
    XLSX.writeFile(wb, 'arsip-nilai-' + d.kelas.replace(/\s+/g, '-') + '-' + d.semester + '-' + d.tahunAjaran.replace('/', '-') + '.xlsx');
  }
  /** Render tabel arsip - semuanya textContent, tidak ada kontrol yang bisa diedit. */
  function renderArchive(d) {
    const summary = $('#ar-summary');
    summary.replaceChildren();
    const left = document.createElement('div');
    const name = document.createElement('p'); name.className = 'who'; name.textContent = 'Kelas ' + d.kelas;
    const meta = document.createElement('p'); meta.className = 'meta';
    meta.textContent = 'Arsip ' + d.semester + ' / ' + d.tahunAjaran;
    const wArch = getPeriodWeightConfig(d.semester, d.tahunAjaran);
    left.append(name, meta);
    if (wArch && wArch.mode === 'CUSTOM') {
      const note = document.createElement('p'); note.className = 'meta';
      note.textContent = formatWeightFormulaNote(d.semester, d.tahunAjaran);
      left.appendChild(note);
    }
    const right = document.createElement('div'); right.className = 'period';
    right.innerHTML = '<span class="badge badge-neutral">ARSIP - HANYA BACA</span>';
    summary.append(left, right);
    summary.classList.remove('hidden');

    const head = $('#ar-table-head'), body = $('#ar-table-body');
    head.replaceChildren(); body.replaceChildren();
    // Komponen nilai diperlihatkan apa adanya (bukan hasil hitung tersembunyi):
    // UH (rata-rata), STS, SAS, lalu nilai akhir.
    const cell = (parent, text, cls) => {
      const td = document.createElement('td'); if (cls) td.className = cls;
      td.textContent = text; parent.appendChild(td); return td;
    };
    const score = (v) => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v))) ? '-' : String(Number(v));
    const hasSas = d.siswa.some(s => d.mapel.some(m => score(s.nilai[m.kode]?.sas) !== '-'));
    const hasProyek = isProyekEnabled(d.semester, d.tahunAjaran) || d.siswa.some(s => d.mapel.some(m => score(s.nilai[m.kode]?.proyek) !== '-'));
    const cols = 3 + (hasSas ? 1 : 0) + (hasProyek ? 1 : 0);
    const hr = document.createElement('tr');
    const thNis = document.createElement('th'); thNis.rowSpan = 2; thNis.textContent = 'NIS';
    const thNama = document.createElement('th'); thNama.rowSpan = 2; thNama.textContent = 'Nama Siswa';
    hr.append(thNis, thNama);
    d.mapel.forEach(m => { const th = document.createElement('th'); th.className = 'center'; th.colSpan = cols; th.textContent = m.nama; hr.appendChild(th); });
    const hr2 = document.createElement('tr');
    d.mapel.forEach(() => {
      ['UH', 'STS'].concat(hasSas ? ['SAS'] : []).concat(hasProyek ? ['Proyek'] : []).concat(['Akhir']).forEach(label => {
        const th = document.createElement('th'); th.className = 'center'; th.textContent = label; hr2.appendChild(th);
      });
    });
    head.append(hr, hr2);
    const colSpan = 2 + d.mapel.length * cols;
    if (!d.siswa.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = colSpan; td.className = 'empty-state'; td.textContent = 'Tidak ada siswa di kelas ini.';
      tr.appendChild(td); body.appendChild(tr);
    }
    d.siswa.forEach(s => {
      const tr = document.createElement('tr');
      const tdNis = document.createElement('td'); tdNis.className = 'font-semibold'; tdNis.textContent = s.nis;
      const tdNama = document.createElement('td'); tdNama.textContent = s.nama;
      tr.append(tdNis, tdNama);
      d.mapel.forEach(m => {
        const v = s.nilai[m.kode];
        const uhInfo = v ? computeUhInfo([v.uh1, v.uh2, v.uh3, v.uh4, v.uh5]) : { count: 0, avg: 0 };
        const avgRaw = uhInfo.count ? uhInfo.avg : null;
        cell(tr, avgRaw === null ? '-' : String(Math.round(avgRaw * 10) / 10), 'center');
        cell(tr, v ? score(v.sts) : '-', 'center');
        if (hasSas) cell(tr, v ? score(v.sas) : '-', 'center');
        if (hasProyek) cell(tr, v ? score(v.proyek) : '-', 'center');
        let akhir = '';
        if (v) {
          const jenis = hasSas && scoreValid(v.sas) ? 'Akhir Semester' : 'Tengah Semester';
          const allowMissingSts = normalizeMapelTampilRapor(m.tampilRapor) === 'SAS';
          const res = hitungAkhir([v.uh1, v.uh2, v.uh3, v.uh4, v.uh5, v.sts, jenis === 'Akhir Semester' ? v.sas : ''], d.semester, d.tahunAjaran, v.proyek, allowMissingSts, false);
          if (res !== null) akhir = res;
        }
        cell(tr, akhir === '' ? '-' : String(akhir), 'center font-semibold');
      });
      body.appendChild(tr);
    });
    $('#ar-table-wrap').classList.remove('hidden');
  }
  /** Preview rapor periode arsip - struktur sama dengan previewRapor, tetapi
   *  membaca filter ARSIP (#ar-*), bukan periode aktif. */
  async function archivePreview(button) {
    const nis = $('#ar-r-siswa').value;
    const semester = $('#ar-sem').value, tahunAjaran = $('#ar-thn').value, jenisRapor = $('#ar-jenis').value;
    if (!nis || !semester || !tahunAjaran) return safeMsg('ar-print-status', 'Pilih siswa dan periode arsip.', false);
    const seq = ++archiveSeq;
    setBusy(button || $('[data-action="archivePreview"]'), true, 'Mengambil preview...');
    try {
      const d = await api('getRaportData', { nis, semester, tahunAjaran, jenisRapor });
      if (seq !== archiveSeq) return;
      CURRENT_ARCHIVE_RAPOR_DATA = d;
      renderRaportPreviewBody($('#ar-preview'), d, true);
      safeMsg('ar-print-status', 'Preview periode arsip siap.', true);
    } catch (e) { if (seq === archiveSeq) safeMsg('ar-print-status', e.message, false); }
    finally { setBusy(button || $('[data-action="archivePreview"]'), false); }
  }
  function archivePrintHtmlRapor() {
    if (!CURRENT_ARCHIVE_RAPOR_DATA) return safeMsg('ar-print-status', 'Ambil preview terlebih dahulu.', false);
    const withSignature = $('#ar-ttd') ? $('#ar-ttd').checked : true;
    openHtmlPrintModal([CURRENT_ARCHIVE_RAPOR_DATA], {
      title: 'Rapor Arsip · ' + CURRENT_ARCHIVE_RAPOR_DATA.siswa.nama,
      sub: CURRENT_ARCHIVE_RAPOR_DATA.meta.jenis + ' · ' + CURRENT_ARCHIVE_RAPOR_DATA.meta.sem + ' ' + CURRENT_ARCHIVE_RAPOR_DATA.meta.thn,
      withSignature
    });
  }
  async function archiveBulkPrintHtmlRapor(button) {
    const kelas = $('#ar-kelas').value, semester = $('#ar-sem').value, tahunAjaran = $('#ar-thn').value;
    const jenisRapor = $('#ar-jenis').value;
    if (!kelas || !semester || !tahunAjaran) return safeMsg('ar-print-status', 'Pilih kelas dan periode.', false);
    const withSignature = $('#ar-ttd') ? $('#ar-ttd').checked : true;
    await runBulkHtmlPrint(kelas, semester, tahunAjaran, jenisRapor, withSignature, button || $('[data-action="archiveBulkPrintHtmlRapor"]'), 'ar-print-status');
  }
  /** Buat PDF satu siswa untuk periode arsip (menulis file BARU ke Drive). */
  async function archivePrint(button) {
    if (!CURRENT_ARCHIVE_RAPOR_DATA) return safeMsg('ar-print-status', 'Ambil preview terlebih dahulu.', false);
    const data = CURRENT_ARCHIVE_RAPOR_DATA;
    const withSignature = $('#ar-ttd') ? $('#ar-ttd').checked : false;
    setBusy(button || $('[data-action="archivePrint"]'), true, 'Membuat PDF...');
    try {
      const result = await api('generatePdf', {
        nis: data.siswa.nis, semester: data.meta.sem, tahunAjaran: data.meta.thn,
        jenisRapor: data.meta.jenis, withSignature: withSignature
      });
      if (!result.url) throw new Error('Server tidak mengembalikan URL PDF.');
      window.open(result.url, '_blank', 'noopener');
      safeMsg('ar-print-status', 'PDF arsip dibuat.', true);
    } catch (e) { safeMsg('ar-print-status', e.message, false); }
    finally { setBusy(button || $('[data-action="archivePrint"]'), false); }
  }
  /** Buat PDF seluruh kelas untuk periode arsip (bertahap anti-timeout). */
  async function archiveBulkPrint(button) {
    const kelas = $('#ar-kelas').value, semester = $('#ar-sem').value, tahunAjaran = $('#ar-thn').value;
    const jenisRapor = $('#ar-jenis').value;
    if (!kelas || !semester || !tahunAjaran) return safeMsg('ar-print-status', 'Pilih kelas dan periode.', false);
    const withSignature = $('#ar-ttd') ? $('#ar-ttd').checked : false;
    const btn = button || $('[data-action="archiveBulkPrint"]');
    const opts = Array.from($('#ar-r-siswa')?.options || []).filter(o => o.value);
    let students = opts.map(o => ({ nis: o.value, nama: o.textContent }));
    if (!students.length) {
      setBusy(btn, true, 'Memuat siswa arsip…');
      try {
        const fetched = await api('getArchiveStudents', { kelas, semester, tahunAjaran });
        if (Array.isArray(fetched) && fetched.length) {
          setOptions($('#ar-r-siswa'), fetched.map(s => [s.nis, s.nama]), '-Pilih Siswa-');
          students = fetched.map(s => ({ nis: s.nis, nama: s.nama }));
        }
      } catch (e) { setBusy(btn, false); return safeMsg('ar-print-status', e.message, false); }
      finally { setBusy(btn, false); }
    }
    if (!students.length) return safeMsg('ar-print-status', 'Daftar siswa arsip kosong.', false);
    if (!await confirmBar('Akan dibuat ' + students.length + ' PDF arsip kelas ' + kelas + ' (' + semester + ' ' + tahunAjaran + '). Lanjutkan?', 'Cetak Semua Arsip')) return;
    await sequentialBulkPrint({
      kelas, semester, tahunAjaran, jenisRapor, withSignature, students,
      button: btn,
      statusId: 'ar-print-status', resultId: 'ar-print-result'
    });
  }

  // -------------- Fase 5: Buku Induk, Transkrip Nilai Rapor & Grafik SVG
  function populateChartMapelSelect(sel, journey) {
    if (!sel) return;
    const prev = sel.value || '__AVG__';
    const opts = [['__AVG__', 'Rata-rata Seluruh Mata Pelajaran']]
      .concat(((journey && journey.transkripMapel) || []).map(m => [m.kodeMapel, m.mapel]));
    setOptions(sel, opts, false);
    if (opts.some(o => o[0] === prev)) sel.value = prev;
    else sel.value = '__AVG__';
  }
  function renderJourneySvgChart(container, journey, selectedKode) {
    if (!container) return;
    const periods = (journey && journey.periods) || [];
    if (!periods.length) {
      container.innerHTML = '<div class="empty-state">Belum ada riwayat nilai untuk ditampilkan pada grafik.</div>';
      return;
    }
    const avgVals = periods.map(p => (p.rataRataPeriode !== null && p.rataRataPeriode !== undefined ? Number(p.rataRataPeriode) : null));
    const mapelObj = (selectedKode && selectedKode !== '__AVG__')
      ? ((journey.transkripMapel || []).find(m => m.kodeMapel === selectedKode) || null)
      : null;
    const mapelVals = mapelObj
      ? mapelObj.nilaiPerPeriode.map(v => (v !== null && v !== undefined ? Number(v) : null))
      : [];
    const allNums = avgVals.concat(mapelVals).filter(v => v !== null && Number.isFinite(v));
    if (!allNums.length) {
      container.innerHTML = '<div class="empty-state">Nilai rapor masih kosong — grafik akan otomatis muncul setelah nilai diisi.</div>';
      return;
    }
    const yMin = Math.min(50, Math.floor(Math.min.apply(null, allNums) / 10) * 10);
    const yMax = 100;
    const W = 680, H = 232, padL = 44, padR = 26, padT = 20, padB = 46;
    const innerW = W - padL - padR, innerH = H - padT - padB;
    const xPos = idx => periods.length === 1 ? padL + innerW / 2 : padL + (idx * innerW) / (periods.length - 1);
    const yPos = val => padT + innerH - ((val - yMin) / Math.max(1, yMax - yMin)) * innerH;

    const gradId = 'eraporChartGrad-' + Math.random().toString(36).slice(2, 8);
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Grafik Perkembangan Nilai Siswa">'
      + '<title>Grafik Perkembangan Nilai Lintas Semester</title>'
      + '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">'
      + '<stop offset="0%" stop-color="#E5232B" stop-opacity="0.22"/>'
      + '<stop offset="100%" stop-color="#E5232B" stop-opacity="0.01"/>'
      + '</linearGradient></defs>';

    for (let g = yMin; g <= yMax; g += 10) {
      const y = yPos(g).toFixed(1);
      svg += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="rgba(148,163,184,0.28)" stroke-dasharray="3 3" stroke-width="1"/>';
      svg += '<text x="' + (padL - 8) + '" y="' + (Number(y) + 4).toFixed(1) + '" text-anchor="end" font-size="10.5" fill="var(--ink-3, #6B7280)">' + g + '</text>';
    }

    const avgPts = [];
    avgVals.forEach((v, idx) => { if (v !== null) avgPts.push({ x: xPos(idx), y: yPos(v), val: v, lbl: periods[idx].label }); });
    if (avgPts.length >= 2) {
      const areaD = 'M' + avgPts[0].x.toFixed(1) + ',' + yPos(yMin).toFixed(1) + ' '
        + avgPts.map(pt => 'L' + pt.x.toFixed(1) + ',' + pt.y.toFixed(1)).join(' ')
        + ' L' + avgPts[avgPts.length - 1].x.toFixed(1) + ',' + yPos(yMin).toFixed(1) + ' Z';
      svg += '<path d="' + areaD + '" fill="url(#' + gradId + ')"/>';
      svg += '<polyline fill="none" stroke="#E5232B" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" points="'
        + avgPts.map(pt => pt.x.toFixed(1) + ',' + pt.y.toFixed(1)).join(' ') + '"/>';
    }
    avgPts.forEach(pt => {
      svg += '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="4.5" fill="#E5232B" stroke="var(--surface, #FFFFFF)" stroke-width="1.5"/>';
      svg += '<text x="' + pt.x.toFixed(1) + '" y="' + (pt.y - 9).toFixed(1) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="#E5232B">' + pt.val + '</text>';
    });

    if (mapelObj) {
      const mPts = [];
      mapelVals.forEach((v, idx) => { if (v !== null) mPts.push({ x: xPos(idx), y: yPos(v), val: v }); });
      if (mPts.length >= 2) {
        svg += '<polyline fill="none" stroke="#2563EB" stroke-width="2.4" stroke-dasharray="5 3" stroke-linejoin="round" points="'
          + mPts.map(pt => pt.x.toFixed(1) + ',' + pt.y.toFixed(1)).join(' ') + '"/>';
      }
      mPts.forEach(pt => {
        const lblY = (pt.y + 15 > H - 36) ? (pt.y - 10) : (pt.y + 15);
        svg += '<circle cx="' + pt.x.toFixed(1) + '" cy="' + pt.y.toFixed(1) + '" r="4" fill="#2563EB" stroke="var(--surface, #FFFFFF)" stroke-width="1.5"/>';
        svg += '<text x="' + pt.x.toFixed(1) + '" y="' + lblY.toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#3B82F6">' + pt.val + '</text>';
      });
    }

    periods.forEach((p, idx) => {
      const x = xPos(idx).toFixed(1);
      svg += '<text x="' + x + '" y="' + (H - 22) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink, #1F2937)">' + esc(p.label) + ' (' + esc(p.kelas) + ')</text>';
      svg += '<text x="' + x + '" y="' + (H - 8) + '" text-anchor="middle" font-size="9.5" fill="var(--ink-3, #6B7280)">' + esc(p.semester.slice(0, 3)) + ' ' + esc(p.tahunAjaran) + '</text>';
    });
    svg += '</svg>';
    svg += '<div class="chart-legend">'
      + '<span><span class="chart-legend-dot" style="background:#E5232B"></span>Rata-rata Rapor Semester</span>'
      + (mapelObj ? '<span><span class="chart-legend-dot" style="background:#2563EB"></span>' + esc(mapelObj.mapel) + '</span>' : '')
      + '</div>';
    container.innerHTML = svg;
  }
  async function loadIndukStudentsList() {
    const kelas = $('#induk-kelas')?.value || '';
    const sel = $('#induk-siswa'); if (!sel) return;
    const seq = ++indukSeq;
    try {
      const rows = await api('getIndukStudents', { kelas }) || [];
      if (seq !== indukSeq) return;
      INDUK_STUDENTS_CACHE = rows;
      const opts = rows.map(s => [s.nis, s.nama + ' (' + s.nis + ' · ' + (s.kelas || '-') + (s.status && s.status !== 'Aktif' ? ' · ' + s.status : '') + ')']);
      setOptions(sel, opts, opts.length ? '-Pilih Siswa-' : 'Belum ada data siswa');
      if (opts.length) sel.value = opts[0][0];
    } catch (e) { if (seq === indukSeq) safeMsg('induk-status', e.message, false); }
  }
  function initIndukPage() {
    loadIndukStudentsList();
  }
  async function loadStudentJourney(button) {
    const nis = $('#induk-siswa')?.value;
    if (!nis) return safeMsg('induk-status', 'Pilih siswa terlebih dahulu.', false);
    const seq = ++indukSeq;
    setBusy(button || $('#induk-load-btn'), true, 'Memuat Buku Induk…');
    try {
      const d = await api('getStudentJourney', { nis });
      if (seq !== indukSeq) return;
      CURRENT_JOURNEY_DATA = d;
      renderStudentJourneyView(d);
      safeMsg('induk-status', 'Rekam ' + (d.periods || []).length + ' periode berhasil dimuat.', true);
    } catch (e) { if (seq === indukSeq) safeMsg('induk-status', e.message, false); }
    finally { setBusy(button || $('#induk-load-btn'), false); }
  }
  function renderStudentJourneyView(d) {
    const box = $('#induk-result'); if (!box || !d) return;
    const s = d.siswa || {};
    if ($('#induk-stu-name')) $('#induk-stu-name').textContent = s.nama || '-';
    if ($('#induk-stu-meta')) $('#induk-stu-meta').textContent = 'NIS: ' + (s.nis || '-') + ' · NISN: ' + (s.nisn || '-') + ' · Kelas: ' + (s.kelas || '-') + ' · Status: ' + (s.status || 'Aktif');
    if ($('#induk-kumulatif')) $('#induk-kumulatif').textContent = 'Rata-rata Kumulatif: ' + (d.rataRataKumulatif !== null && d.rataRataKumulatif !== undefined ? d.rataRataKumulatif : '-');

    populateChartMapelSelect($('#induk-chart-mapel'), d);
    renderJourneySvgChart($('#induk-chart-area'), d, $('#induk-chart-mapel')?.value || '__AVG__');

    const periods = d.periods || [];
    const head = $('#induk-matrix-head'), body = $('#induk-matrix-body');
    if (head && body) {
      let hHtml = '<tr><th>No</th><th>Mata Pelajaran</th>';
      periods.forEach(p => {
        hHtml += '<th class="center">' + esc(p.label) + '<div class="text-xs font-normal text-gray-500">' + esc(p.semester.slice(0, 3)) + ' ' + esc(p.tahunAjaran) + '</div></th>';
      });
      hHtml += '<th class="center">Rata-rata</th></tr>';
      head.innerHTML = hHtml;

      if (!(d.transkripMapel || []).length) {
        body.innerHTML = '<tr><td colspan="' + (periods.length + 3) + '" class="empty-state">Belum ada nilai tersimpan untuk siswa ini.</td></tr>';
      } else {
        let bHtml = '';
        d.transkripMapel.forEach((m, idx) => {
          bHtml += '<tr><td class="center">' + (idx + 1) + '</td><td class="font-semibold">' + esc(m.mapel) + '</td>';
          periods.forEach((_, pi) => {
            const val = m.nilaiPerPeriode[pi];
            bHtml += '<td class="center mono font-semibold">' + esc(val !== null && val !== undefined ? val : '-') + '</td>';
          });
          bHtml += '<td class="center mono font-bold text-[#E5232B]">' + esc(m.rataRata !== null && m.rataRata !== undefined ? m.rataRata.toFixed(2) : '-') + '</td></tr>';
        });
        bHtml += '<tr style="background:var(--surface-2)"><td colspan="2" class="font-bold">Rata-rata Periode</td>';
        periods.forEach(p => {
          bHtml += '<td class="center mono font-bold">' + esc(p.rataRataPeriode !== null && p.rataRataPeriode !== undefined ? p.rataRataPeriode.toFixed(2) : '-') + '</td>';
        });
        bHtml += '<td class="center mono font-extrabold text-[#B91C1C]">' + esc(d.rataRataKumulatif !== null && d.rataRataKumulatif !== undefined ? d.rataRataKumulatif.toFixed(2) : '-') + '</td></tr>';
        body.innerHTML = bHtml;
      }
    }

    const kokVisible = (d.sekolah && d.sekolah.enableKokurikuler !== undefined)
      ? (d.sekolah.enableKokurikuler !== 'false')
      : isKokurikulerEnabled();
    const thKok = $('#induk-th-kok');
    if (thKok) thKok.classList.toggle('hidden', !kokVisible);
    const histTitle = $('#induk-hist-title');
    if (histTitle) {
      histTitle.textContent = kokVisible
        ? 'Riwayat Kelas, Kokurikuler, Ekstrakurikuler, Keputusan & Refleksi'
        : 'Riwayat Kelas, Ekstrakurikuler, Keputusan & Refleksi';
    }
    const histBody = $('#induk-hist-body');
    if (histBody) {
      if (!periods.length) {
        histBody.innerHTML = '<tr><td colspan="' + (kokVisible ? 6 : 5) + '" class="empty-state">Belum ada riwayat periode.</td></tr>';
      } else {
        histBody.innerHTML = periods.map(p => {
          const abs = p.absensi || { s: 0, i: 0, a: 0 };
          const eks = (p.ekstrakurikuler || []).map(e => e.nama + ' (' + e.nilai + (e.deskripsi ? ': ' + e.deskripsi : '') + ')').join('; ') || '-';
          const kok = (p.kokurikuler || []).map(k => k.judul + (k.predikat ? ' [' + k.predikat + ']' : (k.ringkasanDimensi ? ' [' + k.ringkasanDimensi + ']' : ''))).join('; ') || '-';
          const kep = (p.catatanWali && p.catatanWali.keputusan) || '-';
          const ref = p.refleksi
            ? '<div class="text-xs text-blue-800 mt-1">Refleksi: ' + esc(p.refleksi.targetBerikutnya || p.refleksi.halDikuasai || p.refleksi.pesanSiswa || 'Tersimpan') + '</div>'
            : '';
          return '<tr><td><b>' + esc(p.label) + '</b><div class="text-xs text-gray-500">' + esc(p.semester) + ' ' + esc(p.tahunAjaran) + '</div></td>'
            + '<td class="center font-semibold">' + esc(p.kelas) + '</td>'
            + '<td class="center mono">' + esc(abs.s) + ' / ' + esc(abs.i) + ' / ' + esc(abs.a) + '</td>'
            + '<td class="text-xs">' + esc(eks) + '</td>'
            + (kokVisible ? '<td class="text-xs">' + esc(kok) + '</td>' : '')
            + '<td class="text-xs font-semibold">' + esc(kep) + ref + '</td></tr>';
        }).join('');
      }
    }
    box.classList.remove('hidden');
  }
  function buildBukuIndukSheetHtml(d) {
    const sek = d.sekolah || {};
    const kokVisible = sek.enableKokurikuler !== undefined ? (sek.enableKokurikuler !== 'false') : isKokurikulerEnabled();
    const s = d.siswa || {};
    const periods = d.periods || [];
    const kota = sek.kotaTerbit || 'Sidoarjo';
    const tgl = sek.tanggalRaporGenap || sek.tanggalRaporGanjil || '....................';
    let matHead = '<tr><th style="width:26px">No</th><th>Mata Pelajaran</th>';
    periods.forEach(p => { matHead += '<th style="width:48px">' + esc(p.label) + '<div style="font-size:6.8pt;font-weight:400">' + esc(p.kelas) + '</div></th>'; });
    matHead += '<th style="width:52px">Rata2</th></tr>';

    let matBody = '';
    (d.transkripMapel || []).forEach((m, i) => {
      matBody += '<tr><td class="r-tc">' + (i + 1) + '</td><td class="r-tb">' + esc(m.mapel) + '</td>';
      periods.forEach((_, pi) => {
        const v = m.nilaiPerPeriode[pi];
        matBody += '<td class="r-tc mono">' + esc(v !== null && v !== undefined ? v : '-') + '</td>';
      });
      matBody += '<td class="r-tc mono r-tb">' + esc(m.rataRata !== null && m.rataRata !== undefined ? m.rataRata.toFixed(2) : '-') + '</td></tr>';
    });
    if (!(d.transkripMapel || []).length) matBody = '<tr><td colspan="' + (periods.length + 3) + '" class="r-tc">Belum ada nilai.</td></tr>';

    let histRows = '';
    periods.forEach(p => {
      const abs = p.absensi || { s: 0, i: 0, a: 0 };
      const eks = (p.ekstrakurikuler || []).map(e => e.nama + ' (' + e.nilai + ')').join(', ') || '-';
      const kok = (p.kokurikuler || []).map(k => k.tema || k.judul).join(', ') || '-';
      histRows += '<tr><td>' + esc(p.semester + ' ' + p.tahunAjaran) + '</td><td class="r-tc">' + esc(p.kelas) + '</td>'
        + '<td class="r-tc mono">' + esc(abs.s + ' / ' + abs.i + ' / ' + abs.a) + '</td>'
        + '<td>' + esc(eks) + '</td>'
        + (kokVisible ? '<td>' + esc(kok) + '</td>' : '')
        + '<td class="r-tc r-tb">' + esc((p.catatanWali && p.catatanWali.keputusan) || '-') + '</td></tr>';
    });

    const kepsekNameTxt = formatPersonNameTitleCase(sek.kepalaSekolah || '') || '.........................';
    const nipRaw = String(sek.nipKepala || '').trim();
    const nipDisplay = nipRaw ? (/^(NIP|NIY)/i.test(nipRaw) ? nipRaw : 'NIP. ' + nipRaw) : '';
    return '<article class="r-print-sheet">'
      + buildPrintKopHtml(sek, 'Lembar Buku Induk Peserta Didik', kokVisible ? 'Rekam Akademik, Kokurikuler & Kehadiran Lintas Semester' : 'Rekam Akademik & Kehadiran Lintas Semester')
      + '<div class="r-print-sec">I. Identitas Peserta Didik</div>'
      + '<div class="r-print-meta">'
      + '<table><tr><td class="lbl">Nama Lengkap</td><td class="sep">:</td><td class="val">' + esc(s.nama || '') + '</td></tr>'
      + '<tr><td class="lbl">NIS / NISN</td><td class="sep">:</td><td class="val">' + esc(s.nis || '-') + ' / ' + esc(s.nisn || '-') + '</td></tr></table>'
      + '<table><tr><td class="lbl">Status Saat Ini</td><td class="sep">:</td><td class="val">' + esc((s.status || 'Aktif') + ' — Kelas ' + (s.kelas || '-')) + '</td></tr>'
      + '<tr><td class="lbl">Rata-rata Kumulatif</td><td class="sep">:</td><td class="val">' + esc(d.rataRataKumulatif !== null && d.rataRataKumulatif !== undefined ? d.rataRataKumulatif.toFixed(2) : '-') + '</td></tr></table>'
      + '</div>'
      + '<div class="r-print-sec">II. Rekapitulasi Nilai Rapor Intrakurikuler Per Semester</div>'
      + '<table class="r-print-table"><thead>' + matHead + '</thead><tbody>' + matBody + '</tbody></table>'
      + '<div class="r-print-sec">' + (kokVisible ? 'III. Riwayat Kehadiran, Ekstrakurikuler &amp; Kokurikuler Per Semester' : 'III. Riwayat Kehadiran &amp; Ekstrakurikuler Per Semester') + '</div>'
      + '<table class="r-print-table"><thead><tr><th>Semester / Tahun</th><th>Kelas</th><th>S / I / A</th><th>Ekstrakurikuler</th>' + (kokVisible ? '<th>Kokurikuler</th>' : '') + '<th>Keputusan</th></tr></thead><tbody>' + (histRows || '<tr><td colspan="' + (kokVisible ? 6 : 5) + '" class="r-tc">-</td></tr>') + '</tbody></table>'
      + '<footer class="r-print-ttd two-col" style="margin-top:18px"><div></div><div><div>' + esc(kota) + ', ' + esc(tgl) + '<br>Kepala ' + esc(sek.namaSekolah || 'Sekolah') + '</div>'
      + '<div class="r-print-ttd-space"></div><div class="r-print-ttd-line"><span class="r-sig-name">' + esc(kepsekNameTxt) + '</span><span class="r-sig-dot">.........................................</span></div>'
      + (nipDisplay ? '<div class="r-print-ttd-nip r-sig-name">' + esc(nipDisplay) + '</div>' : '')
      + '</div></footer></article>';
  }
  function buildTranskripSheetHtml(d) {
    const sek = d.sekolah || {};
    const s = d.siswa || {};
    const periods = d.periods || [];
    const kota = sek.kotaTerbit || 'Sidoarjo';
    const tgl = sek.tanggalRaporGenap || sek.tanggalRaporGanjil || '....................';
    let head = '<tr><th style="width:28px">No</th><th>Mata Pelajaran</th>';
    periods.forEach(p => { head += '<th style="width:46px">' + esc(p.label) + '</th>'; });
    head += '<th style="width:62px">Nilai Akhir</th></tr>';

    let body = '';
    (d.transkripMapel || []).forEach((m, i) => {
      body += '<tr><td class="r-tc">' + (i + 1) + '</td><td class="r-tb">' + esc(m.mapel) + '</td>';
      periods.forEach((_, pi) => {
        const v = m.nilaiPerPeriode[pi];
        body += '<td class="r-tc mono">' + esc(v !== null && v !== undefined ? v : '-') + '</td>';
      });
      body += '<td class="r-tc mono r-tb">' + esc(m.rataRata !== null && m.rataRata !== undefined ? m.rataRata.toFixed(2) : '-') + '</td></tr>';
    });
    if ((d.transkripMapel || []).length) {
      body += '<tr style="background:#F3F4F6"><td colspan="2" class="r-tb r-tc">Rata-Rata Keseluruhan</td>';
      periods.forEach(p => {
        body += '<td class="r-tc r-tb mono">' + esc(p.rataRataPeriode !== null && p.rataRataPeriode !== undefined ? p.rataRataPeriode.toFixed(2) : '-') + '</td>';
      });
      body += '<td class="r-tc r-tb mono" style="color:#B91C1C">' + esc(d.rataRataKumulatif !== null && d.rataRataKumulatif !== undefined ? d.rataRataKumulatif.toFixed(2) : '-') + '</td></tr>';
    } else {
      body = '<tr><td colspan="' + (periods.length + 3) + '" class="r-tc">Belum ada nilai rapor.</td></tr>';
    }

    const kepsekNameTxt = formatPersonNameTitleCase(sek.kepalaSekolah || '') || '.........................';
    const nipRaw = String(sek.nipKepala || '').trim();
    const nipDisplay = nipRaw ? (/^(NIP|NIY)/i.test(nipRaw) ? nipRaw : 'NIP. ' + nipRaw) : '';
    const smtRangeLabel = periods.length
      ? (periods.length === 1
        ? ('Rekapitulasi Nilai Rapor ' + periods[0].label)
        : ('Rekapitulasi Nilai Rapor Semester ' + (periods[0].index || 1) + ' s.d. Semester ' + (periods[periods.length - 1].index || periods.length)))
      : 'Rekapitulasi Nilai Rapor Seluruh Semester';
    return '<article class="r-print-sheet">'
      + buildPrintKopHtml(sek, 'Transkrip Nilai Rapor (TNR)', 'Kurikulum Merdeka · Rekapitulasi Seluruh Semester')
      + '<div class="r-print-meta">'
      + '<table><tr><td class="lbl">Nama Peserta Didik</td><td class="sep">:</td><td class="val">' + esc(s.nama || '') + '</td></tr>'
      + '<tr><td class="lbl">NIS / NISN</td><td class="sep">:</td><td class="val">' + esc(s.nis || '-') + ' / ' + esc(s.nisn || '-') + '</td></tr></table>'
      + '<table><tr><td class="lbl">Kelas Terakhir</td><td class="sep">:</td><td class="val">' + esc(s.kelas || '-') + '</td></tr>'
      + '<tr><td class="lbl">Status Akademik</td><td class="sep">:</td><td class="val">' + esc(s.status || 'Aktif') + '</td></tr></table>'
      + '</div>'
      + '<div class="r-print-sec">' + esc(smtRangeLabel) + '</div>'
      + '<table class="r-print-table"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>'
      + '<p style="font-size:8.6pt;color:#4B5563;margin-top:8px">Transkrip nilai rapor ini disusun sesuai dengan data hasil belajar peserta didik pada seluruh semester di ' + esc(sek.namaSekolah || 'sekolah') + ' untuk digunakan sebagaimana mestinya.</p>'
      + '<footer class="r-print-ttd two-col" style="margin-top:20px"><div></div><div><div>' + esc(kota) + ', ' + esc(tgl) + '<br>Kepala ' + esc(sek.namaSekolah || 'Sekolah') + '</div>'
      + '<div class="r-print-ttd-space"></div><div class="r-print-ttd-line"><span class="r-sig-name">' + esc(kepsekNameTxt) + '</span><span class="r-sig-dot">.........................................</span></div>'
      + (nipDisplay ? '<div class="r-print-ttd-nip r-sig-name">' + esc(nipDisplay) + '</div>' : '')
      + '</div></footer></article>';
  }
  function printBukuIndukHtml() {
    if (!CURRENT_JOURNEY_DATA) return toast('Muat Buku Induk siswa terlebih dahulu.', false);
    openHtmlPrintModal([CURRENT_JOURNEY_DATA], {
      title: 'Buku Induk ' + (CURRENT_JOURNEY_DATA.siswa?.nama || ''),
      sub: 'Format A4 · Rekam Lintas Semester',
      withSignature: true,
      renderer: buildBukuIndukSheetHtml
    });
  }
  function printTranskripHtml() {
    if (!CURRENT_JOURNEY_DATA) return toast('Muat Buku Induk siswa terlebih dahulu.', false);
    openHtmlPrintModal([CURRENT_JOURNEY_DATA], {
      title: 'Transkrip Nilai Rapor (TNR) — ' + (CURRENT_JOURNEY_DATA.siswa?.nama || ''),
      sub: 'Format A4 · Rekap Nilai Akhir',
      withSignature: true,
      renderer: buildTranskripSheetHtml
    });
  }
  function exportStudentJourneyExcel() {
    if (!CURRENT_JOURNEY_DATA) return toast('Muat Buku Induk siswa terlebih dahulu.', false);
    const d = CURRENT_JOURNEY_DATA, periods = d.periods || [];
    const header = ['Kode', 'Mata Pelajaran', ...periods.map(p => p.label + ' (' + p.semester + ' ' + p.tahunAjaran + ')'), 'Rata-rata'];
    const rows = (d.transkripMapel || []).map(m => [
      m.kodeMapel, m.mapel,
      ...periods.map((_, i) => (m.nilaiPerPeriode[i] ?? '-')),
      m.rataRata ?? '-'
    ]);
    const kokVisible = (d.sekolah && d.sekolah.enableKokurikuler !== undefined)
      ? (d.sekolah.enableKokurikuler !== 'false')
      : isKokurikulerEnabled();
    const hHeader = ['Periode', 'Semester', 'Tahun Ajaran', 'Kelas', 'Sakit', 'Izin', 'Alpha', 'Ekstrakurikuler', ...(kokVisible ? ['Kokurikuler'] : []), 'Keputusan', 'Refleksi Siswa'];
    const hRows = periods.map(p => [
      p.label, p.semester, p.tahunAjaran, p.kelas,
      p.absensi?.s ?? 0, p.absensi?.i ?? 0, p.absensi?.a ?? 0,
      (p.ekstrakurikuler || []).map(e => e.nama + ' (' + e.nilai + ')').join('; '),
      ...(kokVisible ? [(p.kokurikuler || []).map(k => k.judul + (k.predikat ? ' [' + k.predikat + ']' : '') + (k.narasi ? ': ' + k.narasi : (k.deskripsi ? ': ' + k.deskripsi : ''))).join('; ')] : []),
      p.catatanWali?.keputusan || '',
      p.refleksi ? (p.refleksi.targetBerikutnya || p.refleksi.halDikuasai || p.refleksi.pesanSiswa || '') : ''
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), 'Transkrip Nilai');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([hHeader, ...hRows]), 'Riwayat Semester');
    XLSX.writeFile(wb, 'buku-induk-' + String(d.siswa?.nis || 'siswa') + '.xlsx');
  }

  // -------------------- Fase 6: Portal Link Manager & Portal View Tanpa Login
  function buildPortalShareUrl(token) {
    if (!token) return '';
    try {
      if (typeof location !== 'undefined' && location.origin && location.pathname) {
        return location.origin + location.pathname + '?portal=' + encodeURIComponent(token);
      }
    } catch (_) {}
    return '?portal=' + encodeURIComponent(token);
  }
  function copyTextSafe(text, okMsg) {
    if (!text) return toast('Tautan portal belum tersedia. Klik Buat Link / Reset terlebih dahulu.', false);
    const fallbackNotice = () => toast('Salin tautan secara manual: ' + text, false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(() => toast(okMsg, true)).catch(fallbackNotice);
      return;
    }
    fallbackNotice();
  }
  function renderPortalLinksTable(scope, list) {
    const isWali = scope === 'wali';
    const tbody = $(isWali ? '#prtl-wali-body' : '#prtl-adm-body');
    if (!tbody) return;
    PORTAL_LINKS_CACHE[scope] = list || [];
    tbody.dataset.loaded = '1';
    tbody.replaceChildren();
    const cols = isWali ? 5 : 6;
    if (!list || !list.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = cols; td.className = 'empty-state';
      td.textContent = 'Belum ada siswa pada cakupan kelas ini.';
      tr.appendChild(td); tbody.appendChild(tr); return;
    }
    list.forEach(item => {
      const tr = document.createElement('tr');
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      tr.append(cell(item.nis, 'mono font-semibold'), cell(item.nama, 'font-semibold'));
      if (!isWali) tr.append(cell(item.kelas || '—', 'center'));
      const stTd = document.createElement('td');
      const sb = document.createElement('span');
      if (!item.hasToken) { sb.className = 'badge badge-neutral'; sb.textContent = 'Belum dibuat'; }
      else if (item.active) { sb.className = 'badge badge-ok'; sb.textContent = 'Aktif'; }
      else { sb.className = 'badge badge-bad'; sb.textContent = 'Nonaktif'; }
      stTd.appendChild(sb); tr.appendChild(stTd);
      tr.append(cell(item.lastAccessedAt ? String(item.lastAccessedAt).slice(0, 16) : 'Belum pernah', 'text-xs text-gray-500'));

      const actTd = document.createElement('td'); actTd.className = 'center';
      const wrap = document.createElement('div'); wrap.className = 'flex flex-wrap items-center justify-center gap-1.5';
      const ds = { nis: item.nis, scope };
      wrap.append(
        makeIconBtn({ icon: 'fa-link', title: 'Salin link portal ' + item.nama, action: 'copyPortalLink', dataset: ds, disabled: !item.hasToken || !item.active }),
        makeIconBtn({ icon: 'fa-comment-dots', title: 'Salin pesan WhatsApp ' + item.nama, action: 'copyPortalWa', dataset: ds, disabled: !item.hasToken || !item.active }),
        makeIconBtn({ className: 'btn-secondary btn-icon-only ' + (item.active ? 'btn-icon-warn' : 'btn-icon-ok'), icon: item.active ? 'fa-ban' : 'fa-check-circle', title: item.active ? 'Nonaktifkan link' : 'Aktifkan link', action: 'togglePortalActive', dataset: ds }),
        makeIconBtn({ icon: item.hasToken ? 'fa-sync-alt' : 'fa-plus-circle', title: item.hasToken ? 'Reset token (buat link baru)' : 'Buat link portal', action: 'resetPortalToken', dataset: ds })
      );
      actTd.appendChild(wrap); tr.appendChild(actTd);
      tbody.appendChild(tr);
    });
  }
  async function loadPortalLinksScoped(scope, button) {
    const isWali = scope === 'wali';
    const kelas = isWali ? (USER && USER.waliKelasOf || '') : ($('#w-kelas')?.value || '');
    const statusId = isWali ? 'prtl-wali-status' : 'prtl-adm-status';
    setBusy(button, true, 'Memuat…');
    try {
      const items = await api('getPortalLinks', { kelas }) || [];
      renderPortalLinksTable(scope, items);
      safeMsg(statusId, items.length + ' siswa dimuat.', true);
    } catch (e) { safeMsg(statusId, e.message, false); }
    finally { setBusy(button, false); }
  }
  async function ensurePortalLinksScoped(scope, button) {
    const isWali = scope === 'wali';
    const kelas = isWali ? (USER && USER.waliKelasOf || '') : ($('#w-kelas')?.value || '');
    const statusId = isWali ? 'prtl-wali-status' : 'prtl-adm-status';
    setBusy(button, true, 'Membuat tautan…');
    try {
      const res = await api('ensureClassPortalLinks', { kelas });
      WORKBENCH_CACHE = null;
      renderPortalLinksTable(scope, res.items || []);
      safeMsg(statusId, (res.created || 0) + ' tautan baru dibuat; seluruh tautan siap dibagikan.', true);
    } catch (e) { safeMsg(statusId, e.message, false); }
    finally { setBusy(button, false); }
  }
  function exportPortalLinksExcelScoped(scope) {
    const list = PORTAL_LINKS_CACHE[scope] || [];
    if (!list.length) return toast('Muat daftar link portal terlebih dahulu.', false);
    const header = ['NIS', 'NISN', 'Nama Siswa', 'Kelas', 'Status Link', 'Tautan Portal', 'Template Pesan WhatsApp'];
    const rows = list.map(item => {
      const url = item.token ? buildPortalShareUrl(item.token) : '';
      const msg = url
        ? ('Assalamu\'alaikum Wr. Wb. Berikut tautan Portal Resmi Hasil Belajar ananda ' + item.nama + ' (' + item.kelas + '): ' + url)
        : '';
      return [item.nis, item.nisn || '', item.nama, item.kelas, item.active ? 'Aktif' : (item.hasToken ? 'Nonaktif' : 'Belum dibuat'), url, msg];
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), 'Link Portal Siswa');
    XLSX.writeFile(wb, 'link-portal-' + scope + '.xlsx');
  }
  function loadWaliPortalLinks(b) { return loadPortalLinksScoped('wali', b); }
  function ensureWaliPortalLinks(b) { return ensurePortalLinksScoped('wali', b); }
  function exportWaliPortalExcel() { return exportPortalLinksExcelScoped('wali'); }
  function loadAdminPortalLinks(b) { return loadPortalLinksScoped('admin', b); }
  function ensureAdminPortalLinks(b) { return ensurePortalLinksScoped('admin', b); }
  function exportAdminPortalExcel() { return exportPortalLinksExcelScoped('admin'); }

  function findPortalCachedItem(button) {
    const scope = (button && button.dataset && button.dataset.scope) || 'admin';
    const nis = (button && button.dataset && button.dataset.nis) || '';
    const item = (PORTAL_LINKS_CACHE[scope] || []).find(x => String(x.nis) === String(nis));
    return { scope, nis, item };
  }
  function copyPortalLink(button) {
    const { item } = findPortalCachedItem(button);
    if (!item || !item.token) return toast('Link belum dibuat untuk siswa ini.', false);
    copyTextSafe(buildPortalShareUrl(item.token), 'Tautan portal ' + item.nama + ' disalin ke clipboard.');
  }
  function copyPortalWa(button) {
    const { item } = findPortalCachedItem(button);
    if (!item || !item.token) return toast('Link belum dibuat untuk siswa ini.', false);
    const url = buildPortalShareUrl(item.token);
    const msg = 'Assalamu\'alaikum Wr. Wb. Berikut tautan Portal Resmi eRapor ananda ' + item.nama + ' (Kelas ' + item.kelas + ') untuk melihat rapor & perkembangan nilai:\n' + url;
    copyTextSafe(msg, 'Pesan WhatsApp portal ' + item.nama + ' disalin.');
  }
  async function togglePortalActive(button) {
    const { scope, nis, item } = findPortalCachedItem(button);
    if (!nis) return;
    const nextActive = !(item && item.active);
    setBusy(button, true, 'Menyimpan…');
    try {
      await api('setPortalLinkStatus', { nis, active: nextActive });
      await loadPortalLinksScoped(scope, null);
    } catch (e) { toast(e.message, false); }
    finally { setBusy(button, false); }
  }
  async function resetPortalToken(button) {
    const { scope, nis, item } = findPortalCachedItem(button);
    if (!nis) return;
    if (item && item.hasToken) {
      if (!await confirmBar('Reset token akan membuat link lama milik ' + item.nama + ' tidak berlaku lagi. Lanjutkan?', 'Reset Token Portal')) return;
    }
    setBusy(button, true, 'Mereset…');
    try {
      await api('resetPortalLink', { nis });
      toast('Token portal baru berhasil dibuat untuk ' + (item ? item.nama : nis) + '.', true);
      await loadPortalLinksScoped(scope, null);
    } catch (e) { toast(e.message, false); }
    finally { setBusy(button, false); }
  }

  async function enterPortalMode(token) {
    CURRENT_PORTAL_TOKEN = token;
    document.body?.classList?.remove('overflow-hidden');
    $('#login-view')?.classList.add('hidden');
    $('#boot-view')?.classList.add('hidden');
    $('#reset-view')?.classList.add('hidden');
    $('#app-view')?.classList.add('hidden');
    $('#portal-view')?.classList.remove('hidden');
    setLoadingStatus('Membuka Portal Hasil Belajar Siswa...');
    try {
      const data = await api('getPortalSiswaData', { token }, { auth: false, silent: true });
      CURRENT_PORTAL_DATA = data;
      renderPortalView(data);
    } catch (e) {
      $('#portal-content')?.classList.add('hidden');
      $('#portal-error-box')?.classList.remove('hidden');
      if ($('#portal-error-msg')) $('#portal-error-msg').textContent = (e && e.message) || 'Tautan portal tidak valid.';
    } finally {
      hideLoadingOverlay();
    }
  }
  function renderPortalView(d) {
    if (!d) return;
    $('#portal-error-box')?.classList.add('hidden');
    $('#portal-content')?.classList.remove('hidden');
    const sek = d.sekolah || {};
    const s = d.siswa || {};
    if ($('#portal-school-name')) $('#portal-school-name').textContent = sek.namaSekolah || 'SMPIT Darul Fikri Sidoarjo';
    if ($('#portal-school-sub')) $('#portal-school-sub').textContent = (sek.alamatSekolah || 'Portal Resmi Hasil Belajar Siswa & Orang Tua');
    if ($('#portal-stu-name')) $('#portal-stu-name').textContent = s.nama || '-';
    if ($('#portal-stu-meta')) $('#portal-stu-meta').textContent = 'NIS: ' + (s.nis || '-') + ' · NISN: ' + (s.nisn || '-') + ' · Kelas: ' + (s.kelas || '-') + ' · Status: ' + (s.status || 'Aktif');
    if ($('#portal-avg-badge')) $('#portal-avg-badge').textContent = 'Rata-rata Kumulatif: ' + (d.rataRataKumulatif !== null && d.rataRataKumulatif !== undefined ? d.rataRataKumulatif : '-');

    const periods = d.periods || [];
    const sel = $('#portal-period-sel');
    if (sel) {
      const opts = periods.map((p, idx) => [String(idx), p.label + ' · ' + p.semester + ' ' + p.tahunAjaran + ' (' + p.kelas + ')']);
      setOptions(sel, opts, opts.length ? false : 'Belum ada data semester');
      if (opts.length) sel.value = String(opts.length - 1);
    }
    populateChartMapelSelect($('#portal-chart-mapel'), d);
    renderJourneySvgChart($('#portal-chart-area'), d, $('#portal-chart-mapel')?.value || '__AVG__');
    renderPortalPeriodDetail();
  }
  function renderPortalPeriodDetail() {
    const d = CURRENT_PORTAL_DATA; if (!d) return;
    if ($('#pref-status')) $('#pref-status').textContent = '';
    const periods = d.periods || [];
    const idx = Number($('#portal-period-sel')?.value || Math.max(0, periods.length - 1));
    const p = periods[idx] || null;
    if (!p) {
      $('#portal-btn-sts')?.classList.add('hidden');
      $('#portal-btn-sas')?.classList.add('hidden');
      if ($('#portal-rapor-heading')) $('#portal-rapor-heading').textContent = 'Belum ada data nilai semester';
      if ($('#portal-rapor-sub')) $('#portal-rapor-sub').textContent = '';
      if ($('#portal-nilai-head')) {
        $('#portal-nilai-head').innerHTML = '<tr><th>Mata Pelajaran</th><th class="center">Rata UH</th><th class="center col-sts">STS</th><th class="center col-sas">SAS</th><th class="center">Nilai Akhir</th><th>Capaian Kompetensi</th></tr>';
      }
      if ($('#portal-nilai-body')) $('#portal-nilai-body').innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada nilai yang dipublikasikan.</td></tr>';
      ['#portal-kok-area', '#portal-eks-area', '#portal-abs-area', '#portal-cat-area'].forEach(sel => {
        const el = $(sel); if (el) el.innerHTML = '';
      });
      $('#portal-refleksi-form')?.classList.add('hidden');
      $('#portal-refleksi-readonly')?.classList.remove('hidden');
      if ($('#portal-refleksi-mode')) $('#portal-refleksi-mode').textContent = '';
      if ($('#portal-refleksi-readonly')) $('#portal-refleksi-readonly').innerHTML = '';
      return;
    }
    if ($('#portal-rapor-heading')) $('#portal-rapor-heading').textContent = 'Rincian Nilai ' + p.label + ' (' + p.semester + ' ' + p.tahunAjaran + ')';
    if ($('#portal-rapor-sub')) $('#portal-rapor-sub').textContent = 'Kelas ' + p.kelas + ' · Wali Kelas: ' + (p.waliKelas || '-');

    const activePortalPhase = (d.faseAktif && d.faseAktif.phase) || 'sas';
    const hasSasPublished = (p.nilai || []).some(n => n.nilaiAkhir !== null && n.nilaiAkhir !== undefined);
    $('#portal-btn-sts')?.classList.remove('hidden');
    $('#portal-btn-sas')?.classList.toggle('hidden', !!(p.isAktif && activePortalPhase === 'sts' && !hasSasPublished));
    const portalNilaiList = (p.nilai || []).filter(n => {
      if (p.isAktif && activePortalPhase === 'sts' && normalizeMapelTampilRapor(n.tampilRapor) === 'SAS') return false;
      return true;
    });
    const hasProyek = (p.bobot?.mode === 'CUSTOM' && Number(p.bobot.proyek || 0) > 0)
      || portalNilaiList.some(n => n.proyek !== null && n.proyek !== undefined && n.proyek !== '');
    const thead = $('#portal-nilai-head');
    if (thead) {
      thead.innerHTML = '<tr><th>Mata Pelajaran</th><th class="center">Rata UH</th>'
        + (hasProyek ? '<th class="center">Proyek</th>' : '')
        + '<th class="center col-sts">STS</th><th class="center col-sas">SAS</th><th class="center">Nilai Akhir</th><th>Capaian Kompetensi</th></tr>';
    }
    const colCount = hasProyek ? 7 : 6;
    const tbody = $('#portal-nilai-body');
    if (tbody) {
      if (!portalNilaiList.length) {
        tbody.innerHTML = '<tr><td colspan="' + colCount + '" class="empty-state">Belum ada nilai mapel pada semester ini.</td></tr>';
      } else {
        tbody.innerHTML = portalNilaiList.map(n => {
          const cap = n.nilaiAkhir !== null ? (n.capaianSas || '') : (n.capaianSts || '');
          const tr = normalizeMapelTampilRapor(n.tampilRapor);
          const tag = tr !== 'SEMUA' ? ' <span class="badge badge-neutral ml-1">' + esc(mapelTampilLabel(tr)) + '</span>' : '';
          return '<tr><td class="font-semibold">' + esc(n.mapel) + tag + '</td>'
            + '<td class="center mono">' + esc(n.rataUh ?? '-') + '</td>'
            + (hasProyek ? '<td class="center mono">' + esc(n.proyek ?? '-') + '</td>' : '')
            + '<td class="center mono">' + esc(n.sts ?? '-') + '</td>'
            + '<td class="center mono">' + esc(n.sas ?? '-') + '</td>'
            + '<td class="center mono font-bold text-[#E5232B]">' + esc(n.nilaiEfektif ?? '-') + '</td>'
            + '<td class="text-xs" style="color:var(--ink-2)">' + esc(cap) + '</td></tr>';
        }).join('');
      }
    }
    const kokBox = $('#portal-kok-area'), eksBox = $('#portal-eks-area'), absBox = $('#portal-abs-area'), catBox = $('#portal-cat-area');
    if (kokBox) {
      const kokAllowed = (d.sekolah?.enableKokurikuler !== 'false');
      kokBox.classList.toggle('hidden', !kokAllowed);
      if (kokAllowed) {
        kokBox.innerHTML = '<b>Kokurikuler (8 Dimensi Profil Lulusan):</b><br>' + ((p.kokurikuler || []).length
          ? esc((p.kokurikuler[0] && p.kokurikuler[0].narasi) || p.kokurikuler.map(k => k.judul + ' — ' + (k.deskripsi || k.ringkasanDimensi || '-')).join(' '))
          : 'Belum ada catatan kokurikuler.');
      }
    }
    if (eksBox) {
      const eksDisplayList = (p.isAktif && activePortalPhase === 'sts')
        ? (p.ekstrakurikulerSts || p.ekstrakurikuler || [])
        : ((p.ekstrakurikulerSas && p.ekstrakurikulerSas.length) ? p.ekstrakurikulerSas : (!p.isAktif ? (p.ekstrakurikuler || []) : []));
      eksBox.innerHTML = '<b>Ekstrakurikuler' + (p.isAktif ? ' (' + (activePortalPhase === 'sas' ? 'SAS' : 'STS') + ')' : '') + ':</b><br>' + (eksDisplayList.length
        ? eksDisplayList.map(e => esc(e.nama) + ' (Predikat ' + esc(e.nilai) + ')' + (e.deskripsi ? ' — ' + esc(e.deskripsi) : '')).join('<br>')
        : 'Belum ada data ekstrakurikuler.');
    }
    const abs = p.absensi || { s: 0, i: 0, a: 0 };
    if (absBox) {
      absBox.innerHTML = '<b>Ketidakhadiran:</b><br>Sakit: ' + esc(abs.s) + ' hari · Izin: ' + esc(abs.i) + ' hari · Tanpa Keterangan: ' + esc(abs.a) + ' hari';
    }
    const cat = p.catatanWali || {};
    if (catBox) {
      catBox.innerHTML = '<b>Catatan Wali Kelas:</b><br>' + esc(cat.catatan || '-')
        + (cat.keputusan ? '<br><b>Keputusan:</b> ' + esc(cat.keputusan) : '');
    }

    const refMode = $('#portal-refleksi-mode'), refForm = $('#portal-refleksi-form'), refRo = $('#portal-refleksi-readonly');
    const canEdit = !!d.refleksiEnabled && !!p.isAktif;
    if (refForm) refForm.classList.toggle('hidden', !canEdit);
    if (refRo) refRo.classList.toggle('hidden', canEdit);
    const ref = p.refleksi || {};
    if (canEdit) {
      if (refMode) refMode.textContent = 'Isi refleksi belajar untuk semester berjalan (' + p.semester + ' ' + p.tahunAjaran + ') agar dapat dibaca Wali Kelas.';
      if ($('#pref-dikuasai')) $('#pref-dikuasai').value = ref.halDikuasai || '';
      if ($('#pref-ditingkatkan')) $('#pref-ditingkatkan').value = ref.halPerluDitingkatkan || '';
      if ($('#pref-target')) $('#pref-target').value = ref.targetBerikutnya || '';
      if ($('#pref-pesan')) $('#pref-pesan').value = ref.pesanSiswa || '';
    } else {
      if (refMode) {
        refMode.textContent = !d.refleksiEnabled
          ? 'Fitur pengisian refleksi belajar saat ini dinonaktifkan oleh sekolah.'
          : 'Periode ini adalah arsip historis — refleksi hanya dapat diisi pada semester aktif berjalan.';
      }
      if (refRo) {
        refRo.innerHTML = (p.refleksi && (ref.halDikuasai || ref.halPerluDitingkatkan || ref.targetBerikutnya || ref.pesanSiswa))
          ? ('<div><b>Dikuasai:</b> ' + esc(ref.halDikuasai || '-') + '</div>'
            + '<div><b>Perlu Ditingkatkan:</b> ' + esc(ref.halPerluDitingkatkan || '-') + '</div>'
            + '<div><b>Target:</b> ' + esc(ref.targetBerikutnya || '-') + '</div>'
            + '<div><b>Pesan untuk Wali Kelas:</b> ' + esc(ref.pesanSiswa || '-') + '</div>')
          : '<span class="text-gray-500">Belum ada catatan refleksi pada periode ini.</span>';
      }
    }
  }
  function portalPeriodToRaportData(jenisRapor) {
    const d = CURRENT_PORTAL_DATA; if (!d) return null;
    const periods = d.periods || [];
    const idx = Number($('#portal-period-sel')?.value || Math.max(0, periods.length - 1));
    const p = periods[idx] || null;
    if (!p) return null;
    const isSts = jenisRapor === 'Tengah Semester';
    return {
      siswa: { nis: d.siswa.nis, nisn: d.siswa.nisn || '', nama: d.siswa.nama, kelas: p.kelas },
      nilai: (p.nilai || [])
        .filter(n => mapelMatchesJenisRapor(n.tampilRapor, jenisRapor))
        .map(n => ({
          kodeMapel: n.kodeMapel, mapel: n.mapel,
          rataUh: n.rataUh ?? '-', sts: n.sts ?? '-', sas: n.sas ?? '-', proyek: n.proyek ?? '-',
          nilai: isSts ? (n.nilaiSts ?? '-') : (n.nilaiAkhir ?? '-'),
          capaian: isSts ? (n.capaianSts || '') : (n.capaianSas || ''), kkm: n.kkm
        })),
      absensi: p.absensi || { s: 0, i: 0, a: 0 },
      ekstrakurikuler: isSts ? (p.ekstrakurikulerSts || p.ekstrakurikuler || []) : ((p.ekstrakurikulerSas && p.ekstrakurikulerSas.length) ? p.ekstrakurikulerSas : (!p.isAktif ? (p.ekstrakurikuler || []) : [])),
      kokurikuler: p.kokurikuler || [],
      catatanWali: p.catatanWali || { spiritual: '', sosial: '', catatan: '', keputusan: '' },
      meta: {
        sem: p.semester, thn: p.tahunAjaran, jenis: jenisRapor,
        tanggalRapor: isSts ? (p.tanggalRaporSts || p.tanggalRaporSas || '') : (p.tanggalRaporSas || ''),
        bobot: p.bobot || { mode: 'STANDARD' }, sekolah: d.sekolah || {}
      },
      waliKelas: p.waliKelas || '.........................'
    };
  }
  function portalPrintSts() {
    const rd = portalPeriodToRaportData('Tengah Semester');
    if (!rd) return toast('Belum ada data rapor untuk dicetak.', false);
    openHtmlPrintModal([rd], { title: 'Rapor STS — ' + rd.siswa.nama, sub: rd.meta.sem + ' ' + rd.meta.thn, withSignature: true });
  }
  function portalPrintSas() {
    const rd = portalPeriodToRaportData('Akhir Semester');
    if (!rd) return toast('Belum ada data rapor untuk dicetak.', false);
    openHtmlPrintModal([rd], { title: 'Rapor Akhir Semester — ' + rd.siswa.nama, sub: rd.meta.sem + ' ' + rd.meta.thn, withSignature: true });
  }
  async function savePortalRefleksiForm(button) {
    const d = CURRENT_PORTAL_DATA; if (!d || !CURRENT_PORTAL_TOKEN) return;
    const periods = d.periods || [];
    const idx = Number($('#portal-period-sel')?.value || Math.max(0, periods.length - 1));
    const p = periods[idx]; if (!p) return;
    const payload = {
      token: CURRENT_PORTAL_TOKEN,
      semester: p.semester,
      tahunAjaran: p.tahunAjaran,
      halDikuasai: $('#pref-dikuasai')?.value.trim() || '',
      halPerluDitingkatkan: $('#pref-ditingkatkan')?.value.trim() || '',
      targetBerikutnya: $('#pref-target')?.value.trim() || '',
      pesanSiswa: $('#pref-pesan')?.value.trim() || ''
    };
    setBusy(button, true, 'Menyimpan…');
    try {
      const res = await api('savePortalRefleksi', payload, { auth: false });
      p.refleksi = res.refleksi;
      safeMsg('pref-status', 'Refleksi belajar berhasil disimpan untuk dibaca Wali Kelas.', true);
    } catch (e) { safeMsg('pref-status', e.message, false); }
    finally { setBusy(button, false); }
  }

  // ------------------------------------------- Periode aktif (Operator/Admin)
  async function setActivePeriod(button) {
    const semester = $('#ap-sem').value, tahunAjaran = $('#ap-thn').value;
    if (!semester || !tahunAjaran) return safeMsg('ap-status', 'Pilih semester dan tahun ajaran.', false);
    const aktif = (DATA.periode || {}).aktif;
    if (aktif && aktif.semester === semester && aktif.tahunAjaran === tahunAjaran) {
      return safeMsg('ap-status', 'Periode itu sudah aktif.', false);
    }
    const before = aktif ? aktif.semester + ' ' + aktif.tahunAjaran : '(belum ditetapkan)';
    const pesan = 'Jadikan ' + semester + ' ' + tahunAjaran + ' sebagai periode aktif?\n\n'
      + 'Sebelumnya: ' + before + '\nSeluruh guru & wali kelas akan menulis ke periode baru mulai sekarang; '
      + 'periode lain berubah jadi arsip (hanya baca).';
    if (!await confirmBar(pesan, 'Jadikan Periode Aktif')) return;
    setBusy(button || $('[data-action="setActivePeriod"]'), true, 'Menyimpan...');
    try {
      const r = await api('setActivePeriod', { semester, tahunAjaran });
      DATA.periode = DATA.periode || {};
      DATA.periode.aktif = r.aktif;
      if (Array.isArray(DATA.periode.tersedia)) {
        const exists = DATA.periode.tersedia.some(x => x.semester === r.aktif.semester && x.tahunAjaran === r.aktif.tahunAjaran);
        if (!exists) DATA.periode.tersedia.unshift({ semester: r.aktif.semester, tahunAjaran: r.aktif.tahunAjaran });
      }
      CAPAIAN_CACHE = []; KOKURIKULER_CACHE = null; WORKBENCH_CACHE = null; TAHFIDZ_CACHE = null; CURRENT_GRADE_ROWS = [];
      CURRENT_RAPOR_DATA = null; CURRENT_ARCHIVE_RAPOR_DATA = null; CURRENT_MONITOR_DATA = null; CURRENT_PROGRESS_DATA = null; CURRENT_ARCHIVE_DATA = null;
      DATA.faseAktif = null;
      $('#r-preview')?.classList.add('hidden');
      $('#ar-preview')?.classList.add('hidden');
      applyPeriods();
      syncPhaseMenus();
      await refreshInitialData();
      if (!isTeacherRole(USER)) loadDash();
      saveBootCache();
      safeMsg('ap-status', 'Periode aktif: ' + r.aktif.semester + ' ' + r.aktif.tahunAjaran + '. Berlaku untuk semua pengguna.', true);
    } catch (e) { safeMsg('ap-status', e.message, false); }
    finally { setBusy(button || $('[data-action="setActivePeriod"]'), false); }
  }

  // ------------------------------------------------------------ Password
  async function changePw(button) {
    const oldPassword=$('#pw-old').value,newPassword=$('#pw-new').value,confirmPassword=$('#pw-conf').value;
    if(!oldPassword||!newPassword||!confirmPassword) return safeMsg('p7-msg','Isi semua kolom.',false);
    if(newPassword!==confirmPassword) return safeMsg('p7-msg','Konfirmasi password tidak cocok.',false);
    if(newPassword.length<10) return safeMsg('p7-msg','Password baru minimal 10 karakter.',false);
    setBusy(button||$('[data-action="changePw"]'),true,'Mengubah password…');
    try {
      await api('changePassword',{oldPassword,newPassword}); clearSession(); USER=null;
      safeMsg('p7-msg','Password berubah. Silakan login kembali dengan password baru.',true);
      setTimeout(()=>location.reload(),1500);
    } catch(e) { safeMsg('p7-msg',e.message,false); }
    finally { setBusy(button||$('[data-action="changePw"]'),false); }
  }

  // ------------------------------------------------------------ Monitoring
  async function loadCapaianTracking() {
    const summary = $('#cap-track-summary'), head = $('#cap-track-head'), body = $('#cap-track-body');
    const kSum = $('#cap-kaidah-summary'), kHead = $('#cap-kaidah-head'), kBody = $('#cap-kaidah-body');
    if (!summary || !head || !body) return;
    const seq = ++capaianTrackSeq;
    summary.textContent = 'Memuat status Capaian…'; head.replaceChildren(); body.replaceChildren();
    if (kSum) kSum.textContent = 'Memeriksa kaidah penulisan capaian…';
    if (kHead) kHead.replaceChildren();
    if (kBody) kBody.replaceChildren();
    try {
      const data = await api('getCapaianTracking', {});
      if (seq !== capaianTrackSeq) return;
      const total = Number(data.total || 0);
      const lengkap = data.lengkap !== undefined ? Number(data.lengkap) : Number(data.terisi || 0);
      const totalSts = data.totalSts !== undefined ? Number(data.totalSts) : total;
      const totalSas = data.totalSas !== undefined ? Number(data.totalSas) : total;
      summary.textContent = !data.periode ? 'Periode aktif belum ditetapkan.'
        : total ? 'Periode ' + data.periode.semester + ' ' + data.periode.tahunAjaran + ' · ' + lengkap + '/' + total + ' lengkap (' + data.persen + '%)'
          + (data.terisiSts !== undefined ? ' · STS ' + data.terisiSts + '/' + totalSts + ' · SAS ' + data.terisiSas + '/' + totalSas : '')
        : 'Tidak ada pasangan kelas–mapel terdaftar untuk dilacak.';
      const belumLengkap = data.items || [];
      if (!data.periode) {
        if (kSum) kSum.textContent = 'Periode aktif belum ditetapkan.';
        return;
      }
      if (!belumLengkap.length) {
        summary.textContent += total ? ' · Semua capaian STS & SAS lengkap.' : '';
        const row = document.createElement('tr');
        ['Kelas', 'Kode', 'Mata Pelajaran', 'STS', 'SAS'].forEach(text => { const th = document.createElement('th'); th.textContent = text; row.appendChild(th); });
        head.appendChild(row);
        const tr = document.createElement('tr'); const td = document.createElement('td');
        td.colSpan = 5; td.className = 'empty-state';
        td.textContent = total ? 'Semua capaian STS & SAS telah terisi lengkap.' : 'Belum ada data pelacakan capaian pada periode aktif.';
        tr.appendChild(td); body.appendChild(tr);
      } else {
        const row = document.createElement('tr');
        ['Kelas', 'Kode', 'Mata Pelajaran', 'STS', 'SAS'].forEach(text => { const th = document.createElement('th'); th.textContent = text; row.appendChild(th); });
        head.appendChild(row);
        belumLengkap.forEach(item => {
          const tr = document.createElement('tr');
          const trRule = normalizeMapelTampilRapor(item.tampilRapor);
          const hasSts = item.terisiSts !== undefined ? item.terisiSts : item.terisi;
          const hasSas = Boolean(item.terisiSas);
          const stsCell = trRule === 'SAS' ? '— (Hanya SAS)' : (hasSts ? '✓' : 'Belum');
          const sasCell = trRule === 'STS' ? '— (Hanya STS)' : (hasSas ? '✓' : 'Belum');
          [item.kelas, item.kode, item.nama, stsCell, sasCell].forEach(text => {
            const td = document.createElement('td'); td.textContent = text; tr.appendChild(td);
          });
          body.appendChild(tr);
        });
      }
      if (!Array.isArray(data.filled)) {
        if (kSum) kSum.textContent = data.terisi ? 'Pemeriksaan kaidah penulisan belum tersedia saat ini.' : 'Belum ada capaian terisi untuk diperiksa.';
        return;
      }
      const entries = [];
      data.filled.forEach(item => {
        const trRule = normalizeMapelTampilRapor(item.tampilRapor);
        if (trRule !== 'SAS' && item.capaian && String(item.capaian).trim()) {
          entries.push({ item, jenis: 'STS', text: item.capaian, kaidah: analyzeCapaianKaidah(item.capaian) });
        }
        if (trRule !== 'STS' && item.capaianSas && String(item.capaianSas).trim()) {
          entries.push({ item, jenis: 'SAS', text: item.capaianSas, kaidah: analyzeCapaianKaidah(item.capaianSas, 30) });
        }
      });
      const flagged = entries.filter(x => !x.kaidah.ok);
      if (flagged.length) summary.textContent += ' · ' + flagged.length + ' perlu cek kaidah';
      else if (entries.length) summary.textContent += ' · semua terisi sesuai kaidah';
      if (kSum) {
        kSum.textContent = !entries.length ? 'Belum ada capaian terisi pada periode aktif.'
          : !flagged.length ? 'Semua ' + entries.length + ' deskripsi capaian (STS & SAS) sudah sesuai kaidah penulisan.'
          : 'Ditemukan ' + flagged.length + ' dari ' + entries.length + ' deskripsi terisi yang kurang sesuai kaidah penulisan:';
        kSum.className = 'mb-3 text-sm font-semibold ' + (flagged.length ? 'text-amber-800' : entries.length ? 'text-emerald-700' : '');
      }
      if (kHead && kBody && flagged.length) {
        const khRow = document.createElement('tr');
        ['Kelas', 'Mata Pelajaran', 'Jenis', 'Penginput', 'Deskripsi Tersimpan', 'Catatan Kaidah'].forEach(text => {
          const th = document.createElement('th'); th.textContent = text; khRow.appendChild(th);
        });
        kHead.appendChild(khRow);
        flagged.forEach(({ item, jenis, text, kaidah }) => {
          const tr = document.createElement('tr');
          [
            item.kelas,
            item.nama + ' (' + item.kode + ')',
            jenis,
            item.diinputOleh || '-',
            text,
            kaidah.issues.map(i => i.label).join(' · ')
          ].forEach(val => {
            const td = document.createElement('td'); td.textContent = val; tr.appendChild(td);
          });
          kBody.appendChild(tr);
        });
      } else if (kBody) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.className = 'empty-state';
        td.colSpan = 6;
        td.textContent = entries.length ? 'Semua deskripsi capaian terisi sudah sesuai kaidah.' : 'Belum ada capaian terisi untuk diaudit.';
        tr.appendChild(td);
        kBody.appendChild(tr);
      }
    } catch (e) {
      if (seq !== capaianTrackSeq) return;
      summary.textContent = e.message;
      if (kSum) kSum.textContent = '';
    }
  }
  function computeMonitoringSummary(data) {
    const codes = (data && data.codes) || [];
    const names = (data && data.names) || {};
    const siswa = (data && data.siswa) || [];
    const round2 = v => Math.round(v * 100) / 100;
    const mapelSums = {}, mapelCounts = {};
    const stuAvgValues = [];
    let highestStudent = null;
    const studentAvgs = siswa.map(s => {
      let sum = 0, cnt = 0;
      codes.forEach(c => {
        const raw = s.nilai ? s.nilai[c] : '';
        if (raw === '' || raw === null || raw === undefined) return;
        const num = Number(raw);
        if (!Number.isFinite(num)) return;
        sum += num; cnt++;
        mapelSums[c] = (mapelSums[c] || 0) + num;
        mapelCounts[c] = (mapelCounts[c] || 0) + 1;
      });
      if (!cnt) return null;
      const avg = round2(sum / cnt);
      stuAvgValues.push(avg);
      if (!highestStudent || avg > highestStudent.avg) highestStudent = { nama: s.nama || s.nis, avg };
      return avg;
    });
    const mapelAvgs = {};
    const rankedMapels = [];
    codes.forEach(c => {
      if (mapelCounts[c] > 0) {
        const avg = round2(mapelSums[c] / mapelCounts[c]);
        mapelAvgs[c] = avg;
        rankedMapels.push({ kode: c, nama: names[c] || c, avg });
      }
    });
    rankedMapels.sort((a, b) => b.avg - a.avg);
    const classAvg = stuAvgValues.length ? round2(stuAvgValues.reduce((a, b) => a + b, 0) / stuAvgValues.length) : null;
    return {
      studentAvgs,
      stuAvgValues,
      mapelAvgs,
      classAvg,
      siswaDinilai: stuAvgValues.length,
      highestStudent,
      highestMapel: rankedMapels.length ? rankedMapels[0] : null,
      lowestMapel: rankedMapels.length ? rankedMapels[rankedMapels.length - 1] : null
    };
  }
  function makeKpiChip(label, value, sub, tone) {
    const chip = document.createElement('div');
    chip.className = 'kpi-chip' + (tone ? ' ' + tone : '');
    const lbl = document.createElement('span'); lbl.className = 'kpi-label'; lbl.textContent = label;
    const val = document.createElement('span'); val.className = 'kpi-value mono'; val.textContent = value;
    chip.append(lbl, val);
    if (sub) {
      const s = document.createElement('span'); s.className = 'text-xs text-gray-500'; s.textContent = sub;
      chip.appendChild(s);
    }
    return chip;
  }
  async function loadMonitoring(button) {
    const kelas=$('#m-kelas').value,semester=$('#m-sem').value,tahun=$('#m-thn').value;
    if(!kelas||!semester||!tahun) return toast('Pilih kelas, semester, dan tahun.',false);
    const seq = ++monitorSeq;
    setBusy(button||$('[data-action="loadMonitoring"]'),true,'Memuat leger…');
    try {
      const data=await api('getMonitoringData',{kelas,semester,tahun});
      if (seq !== monitorSeq) return;
      CURRENT_MONITOR_DATA = { kelas, semester, tahun, data };
      const head=$('#m-table-head'),body=$('#m-table-body'),foot=$('#m-table-foot'),kpi=$('#m-kpi-strip');
      head.replaceChildren();body.replaceChildren();
      if (foot) foot.replaceChildren();
      if(!data.siswa||!data.siswa.length) {
        if (kpi) kpi.classList.add('hidden');
        const tr=document.createElement('tr');const td=document.createElement('td');td.colSpan=100;td.className='empty-state';td.textContent='Belum ada data untuk kelas/periode ini.';tr.appendChild(td);body.appendChild(tr);return;
      }
      const sum = computeMonitoringSummary(data);
      if (kpi) {
        kpi.replaceChildren(
          makeKpiChip('Rata-rata Kelas ' + kelas, sum.classAvg !== null ? sum.classAvg.toFixed(2) : '-', sum.siswaDinilai + '/' + data.siswa.length + ' siswa dinilai', sum.classAvg !== null && sum.classAvg >= 80 ? 'ok' : 'info'),
          makeKpiChip('Tertinggi Siswa', sum.highestStudent ? sum.highestStudent.avg.toFixed(2) : '-', sum.highestStudent ? sum.highestStudent.nama : 'Belum ada nilai', 'ok'),
          makeKpiChip('Mapel Tertinggi', sum.highestMapel ? sum.highestMapel.avg.toFixed(2) : '-', sum.highestMapel ? sum.highestMapel.nama : '-'),
          makeKpiChip('Mapel Terendah', sum.lowestMapel ? sum.lowestMapel.avg.toFixed(2) : '-', sum.lowestMapel ? sum.lowestMapel.nama : '-', sum.lowestMapel && sum.lowestMapel.avg < 75 ? 'warn' : '')
        );
        kpi.classList.remove('hidden');
      }
      const codes = data.codes || [];
      const hr=document.createElement('tr');
      ['Nama Siswa',...codes,'Rata-rata','S','I','A','Ekstrakurikuler'].forEach((label,i)=>{
        const th=document.createElement('th');
        const isMapel = i>=1 && i<1+codes.length;
        const isAvg = i===1+codes.length;
        th.className=(i===0?'sticky sticky-end':'')+(isMapel||isAvg?' center':'');
        th.textContent=label;
        if(isMapel) th.title=data.names[label]||label;
        if(isAvg) th.title='Rata-rata nilai mapel terisi per siswa';
        hr.appendChild(th);
      });
      head.appendChild(hr);
      data.siswa.forEach((s, idx)=>{
        const tr=document.createElement('tr');
        const add=(v,cls)=>{const td=document.createElement('td');td.className=cls||'';td.textContent=v===null||v===undefined?'':String(v);tr.appendChild(td);};
        const nameTd = document.createElement('td');
        nameTd.className = 'sticky sticky-end';
        nameTd.style.whiteSpace = 'nowrap';
        const nmSp = document.createElement('div'); nmSp.className = 'font-semibold'; nmSp.textContent = s.nama || '-';
        const nisSp = document.createElement('div'); nisSp.className = 'mono text-xs text-gray-500'; nisSp.textContent = s.nis || '-';
        nameTd.append(nmSp, nisSp);
        tr.appendChild(nameTd);
        codes.forEach(c=>{const v=s.nilai[c];if(v===''||v===null||v===undefined){const td=document.createElement('td');td.className='center font-bold text-red-400';td.textContent='×';td.setAttribute('aria-label','Belum diisi');tr.appendChild(td);}else add(v,'center');});
        const stuAvg = sum.studentAvgs[idx];
        add(stuAvg !== null ? stuAvg.toFixed(2) : '-', 'center mono font-bold');
        add(s.absen.s,'center');add(s.absen.i,'center');add(s.absen.a,'center');add(s.ekskul,'text-xs');body.appendChild(tr);
      });
      if (foot) {
        const fr = document.createElement('tr');
        fr.style.background = 'var(--surface-2)';
        const ftLabel = document.createElement('td');
        ftLabel.className = 'sticky sticky-end font-bold';
        ftLabel.textContent = 'Rata-rata Kelas';
        fr.appendChild(ftLabel);
        codes.forEach(c => {
          const td = document.createElement('td');
          td.className = 'center mono font-bold';
          const v = sum.mapelAvgs[c];
          td.textContent = v !== undefined ? v.toFixed(2) : '-';
          fr.appendChild(td);
        });
        const ftAll = document.createElement('td');
        ftAll.className = 'center mono font-extrabold text-[#B91C1C]';
        ftAll.textContent = sum.classAvg !== null ? sum.classAvg.toFixed(2) : '-';
        fr.appendChild(ftAll);
        for (let k = 0; k < 4; k++) fr.appendChild(document.createElement('td'));
        foot.appendChild(fr);
      }
    } catch(e) { if (seq === monitorSeq) toast(e.message,false); }
    finally { if (seq === monitorSeq) setBusy(button||$('[data-action="loadMonitoring"]'),false); }
  }
  function exportMonitoringExcel() {
    if (!CURRENT_MONITOR_DATA || !CURRENT_MONITOR_DATA.data || !CURRENT_MONITOR_DATA.data.siswa?.length) {
      return toast('Tampilkan leger kelas terlebih dahulu.', false);
    }
    const { kelas, semester, tahun, data } = CURRENT_MONITOR_DATA;
    const codes = data.codes || [];
    const sum = computeMonitoringSummary(data);
    const header = ['NIS', 'Nama Siswa', ...codes.map(c => (data.names[c] ? c + ' (' + data.names[c] + ')' : c)), 'Rata-rata', 'Sakit', 'Izin', 'Alpha', 'Ekstrakurikuler'];
    const rows = data.siswa.map((s, idx) => [
      String(s.nis), s.nama,
      ...codes.map(c => { const v = s.nilai[c]; return (v === '' || v === null || v === undefined) ? '-' : Number(v); }),
      sum.studentAvgs[idx] !== null ? sum.studentAvgs[idx] : '-',
      s.absen.s, s.absen.i, s.absen.a, s.ekskul
    ]);
    rows.push([
      '', 'Rata-rata Kelas',
      ...codes.map(c => sum.mapelAvgs[c] !== undefined ? sum.mapelAvgs[c] : '-'),
      sum.classAvg !== null ? sum.classAvg : '-',
      '', '', '', ''
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), ('Leger ' + kelas).slice(0, 31));
    XLSX.writeFile(wb, 'leger-' + kelas.replace(/\s+/g, '-') + '-' + semester + '-' + tahun.replace('/', '-') + '.xlsx');
  }
  async function loadClassAverages(button) {
    const semester = $('#ma-sem')?.value, tahun = $('#ma-thn')?.value;
    if (!semester || !tahun) return toast('Pilih semester dan tahun ajaran.', false);
    const seq = ++classAvgSeq;
    setBusy(button || $('[data-action="loadClassAverages"]'), true, 'Memuat…');
    const body = $('#ma-table-body'), head = $('#ma-table-head'), foot = $('#ma-table-foot');
    if (head) head.replaceChildren();
    if (foot) foot.replaceChildren();
    if (body) body.innerHTML = '<tr><td colspan="10">' + buildSkeletonHtml('rows', 5) + '</td></tr>';
    try {
      let res;
      try {
        res = await api('getClassAverages', { semester, tahun });
      } catch (err) {
        if (!err || err.code !== 'UNKNOWN_ACTION') throw err;
        // Fallback jika backend GAS belum di-deploy ulang: hitung dari getMonitoringData per kelas.
        const classList = (DATA.kelas || []).slice().sort((a, b) => String(a).localeCompare(String(b), 'id', { numeric: true }));
        const perClass = await Promise.all(classList.map(k => api('getMonitoringData', { kelas: k, semester, tahun }).then(d => ({ k, d })).catch(() => null)));
        const round2 = v => Math.round(v * 100) / 100;
        const unionCodes = new Set();
        const names = {};
        const classes = [];
        const allAvgs = [];
        perClass.forEach(item => {
          if (!item || !item.d || !item.d.siswa || !item.d.siswa.length) return;
          const sum = computeMonitoringSummary(item.d);
          Object.assign(names, item.d.names || {});
          (item.d.codes || []).forEach(c => unionCodes.add(c));
          sum.stuAvgValues.forEach(v => allAvgs.push(v));
          classes.push({
            kelas: item.k,
            jumlahSiswa: item.d.siswa.length,
            siswaDinilai: sum.siswaDinilai,
            mapelCount: (item.d.codes || []).length,
            rataRata: sum.classAvg,
            tertinggi: sum.stuAvgValues.length ? Math.max.apply(null, sum.stuAvgValues) : null,
            terendah: sum.stuAvgValues.length ? Math.min.apply(null, sum.stuAvgValues) : null,
            mapelAverages: sum.mapelAvgs
          });
        });
        const codes = [...unionCodes].sort((a, b) => {
          const ia = raporMapelOrderIndex(a, names[a] || a);
          const ib = raporMapelOrderIndex(b, names[b] || b);
          return ia !== ib ? ia - ib : String(names[a] || a).localeCompare(String(names[b] || b));
        });
        res = {
          semester, tahun,
          overallAvg: allAvgs.length ? round2(allAvgs.reduce((a, b) => a + b, 0) / allAvgs.length) : null,
          codes, names, classes
        };
      }
      if (seq !== classAvgSeq) return;
      CURRENT_CLASS_AVG_DATA = res;
      renderClassAveragesTable(res);
    } catch (e) {
      if (seq !== classAvgSeq) return;
      if (body) body.innerHTML = '<tr><td colspan="10" class="empty-state bad">' + esc(e.message) + '</td></tr>';
      toast(e.message, false);
    } finally {
      if (seq === classAvgSeq) setBusy(button || $('[data-action="loadClassAverages"]'), false);
    }
  }
  function renderClassAveragesTable(res) {
    const head = $('#ma-table-head'), body = $('#ma-table-body'), foot = $('#ma-table-foot'), kpi = $('#ma-kpi-strip');
    if (!head || !body) return;
    head.replaceChildren(); body.replaceChildren();
    if (foot) foot.replaceChildren();
    const classes = (res && res.classes) || [];
    const codes = (res && res.codes) || [];
    const names = (res && res.names) || {};
    if (!classes.length) {
      if (kpi) kpi.classList.add('hidden');
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 10; td.className = 'empty-state'; td.textContent = 'Belum ada data nilai kelas pada periode ini.';
      tr.appendChild(td); body.appendChild(tr);
      return;
    }
    const ranked = classes.filter(c => c.rataRata !== null && c.rataRata !== undefined).slice().sort((a, b) => b.rataRata - a.rataRata);
    const best = ranked[0] || null;
    const worst = ranked.length ? ranked[ranked.length - 1] : null;
    if (kpi) {
      kpi.replaceChildren(
        makeKpiChip('Rata-rata Sekolah', res.overallAvg !== null && res.overallAvg !== undefined ? Number(res.overallAvg).toFixed(2) : '-', res.semester + ' ' + res.tahun, 'info'),
        makeKpiChip('Kelas Tertinggi', best ? best.rataRata.toFixed(2) : '-', best ? 'Kelas ' + best.kelas : '-', 'ok'),
        makeKpiChip('Kelas Terendah', worst ? worst.rataRata.toFixed(2) : '-', worst ? 'Kelas ' + worst.kelas : '-', worst && worst.rataRata < 75 ? 'warn' : ''),
        makeKpiChip('Total Kelas', String(classes.length), classes.reduce((s, c) => s + (c.siswaDinilai || 0), 0) + ' siswa dinilai')
      );
      kpi.classList.remove('hidden');
    }
    const hr = document.createElement('tr');
    ['Kelas', 'Dinilai', 'Rata-rata Kelas', 'Tertinggi', 'Terendah', ...codes].forEach((lbl, idx) => {
      const th = document.createElement('th');
      th.className = (idx === 0 ? 'sticky sticky-end' : 'center');
      th.textContent = lbl;
      if (idx >= 5) th.title = names[lbl] || lbl;
      hr.appendChild(th);
    });
    head.appendChild(hr);

    const colSums = {}, colCnts = {};
    classes.forEach(c => {
      const tr = document.createElement('tr');
      const tdKelas = document.createElement('td');
      tdKelas.className = 'sticky sticky-end';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'font-bold text-left hover:underline text-[#B91C1C]';
      btn.dataset.action = 'openClassLegerFromAvg';
      btn.dataset.kelas = c.kelas;
      btn.title = 'Klik untuk membuka Leger Kelas ' + c.kelas;
      btn.textContent = c.kelas;
      tdKelas.appendChild(btn);
      tr.appendChild(tdKelas);

      const addTd = (txt, cls) => {
        const td = document.createElement('td'); td.className = cls || 'center';
        td.textContent = txt; tr.appendChild(td);
      };
      addTd((c.siswaDinilai || 0) + '/' + (c.jumlahSiswa || 0), 'center mono text-xs');

      const tdAvg = document.createElement('td'); tdAvg.className = 'center';
      if (c.rataRata !== null && c.rataRata !== undefined) {
        const b = document.createElement('span');
        b.className = 'badge mono ' + (c.rataRata >= 85 ? 'badge-ok' : c.rataRata >= 75 ? 'badge-neutral' : 'badge-warn');
        b.textContent = Number(c.rataRata).toFixed(2);
        tdAvg.appendChild(b);
      } else tdAvg.textContent = '-';
      tr.appendChild(tdAvg);

      addTd(c.tertinggi !== null && c.tertinggi !== undefined ? Number(c.tertinggi).toFixed(2) : '-', 'center mono text-xs');
      addTd(c.terendah !== null && c.terendah !== undefined ? Number(c.terendah).toFixed(2) : '-', 'center mono text-xs');
      codes.forEach(kode => {
        const v = c.mapelAverages ? c.mapelAverages[kode] : undefined;
        if (v !== undefined && v !== null && Number.isFinite(Number(v))) {
          const num = Number(v);
          colSums[kode] = (colSums[kode] || 0) + num;
          colCnts[kode] = (colCnts[kode] || 0) + 1;
          addTd(num.toFixed(2), 'center mono');
        } else addTd('-', 'center text-gray-400');
      });
      body.appendChild(tr);
    });

    if (foot) {
      const fr = document.createElement('tr');
      fr.style.background = 'var(--surface-2)';
      const tdLbl = document.createElement('td'); tdLbl.className = 'sticky sticky-end font-bold'; tdLbl.textContent = 'Rata-rata Semua Kelas';
      const tdDin = document.createElement('td'); tdDin.className = 'center mono font-semibold';
      tdDin.textContent = classes.reduce((s, c) => s + (c.siswaDinilai || 0), 0) + '/' + classes.reduce((s, c) => s + (c.jumlahSiswa || 0), 0);
      const tdOv = document.createElement('td'); tdOv.className = 'center mono font-extrabold text-[#B91C1C]';
      tdOv.textContent = res.overallAvg !== null && res.overallAvg !== undefined ? Number(res.overallAvg).toFixed(2) : '-';
      fr.append(tdLbl, tdDin, tdOv, document.createElement('td'), document.createElement('td'));
      codes.forEach(kode => {
        const td = document.createElement('td'); td.className = 'center mono font-bold';
        td.textContent = colCnts[kode] > 0 ? (colSums[kode] / colCnts[kode]).toFixed(2) : '-';
        fr.appendChild(td);
      });
      foot.appendChild(fr);
    }
  }
  function openClassLegerFromAvg(button) {
    const kelas = button?.dataset?.kelas || '';
    const sem = $('#ma-sem')?.value || '', thn = $('#ma-thn')?.value || '';
    if (kelas && $('#m-kelas')) $('#m-kelas').value = kelas;
    if (sem && $('#m-sem')) $('#m-sem').value = sem;
    if (thn && $('#m-thn')) $('#m-thn').value = thn;
    switchMonTab('leger');
    if (kelas && sem && thn) loadMonitoring();
  }
  function exportClassAveragesExcel() {
    if (!CURRENT_CLASS_AVG_DATA || !CURRENT_CLASS_AVG_DATA.classes?.length) {
      return toast('Muat rata-rata semua kelas terlebih dahulu.', false);
    }
    const res = CURRENT_CLASS_AVG_DATA;
    const codes = res.codes || [], names = res.names || {};
    const header = ['Kelas', 'Siswa Dinilai', 'Total Siswa', 'Rata-rata Kelas', 'Tertinggi', 'Terendah', ...codes.map(c => names[c] ? c + ' (' + names[c] + ')' : c)];
    const colSums = {}, colCnts = {};
    const rows = res.classes.map(c => [
      c.kelas, c.siswaDinilai || 0, c.jumlahSiswa || 0,
      c.rataRata ?? '-', c.tertinggi ?? '-', c.terendah ?? '-',
      ...codes.map(kode => {
        const v = c.mapelAverages ? c.mapelAverages[kode] : undefined;
        if (v !== undefined && v !== null && Number.isFinite(Number(v))) {
          colSums[kode] = (colSums[kode] || 0) + Number(v);
          colCnts[kode] = (colCnts[kode] || 0) + 1;
          return Number(v);
        }
        return '-';
      })
    ]);
    rows.push([
      'Rata-rata Semua Kelas',
      res.classes.reduce((s, c) => s + (c.siswaDinilai || 0), 0),
      res.classes.reduce((s, c) => s + (c.jumlahSiswa || 0), 0),
      res.overallAvg ?? '-', '', '',
      ...codes.map(kode => colCnts[kode] > 0 ? Math.round((colSums[kode] / colCnts[kode]) * 100) / 100 : '-')
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), 'Rata-rata Kelas');
    XLSX.writeFile(wb, 'rata-rata-kelas-' + res.semester + '-' + String(res.tahun).replace('/', '-') + '.xlsx');
  }

  // ------------------------------------------------ Operator: data siswa
  function siswaFormOptions(kelas, status) {
    const classes = DATA.kelas || [];
    const sel = $('#w-kelas-input');
    if (sel) {
      setOptions(sel, classes, '-Pilih Kelas-');
      if (kelas !== undefined && kelas !== null) sel.value = kelas;
    }
    const stSel = $('#w-status-input');
    if (stSel) stSel.value = status || 'Aktif';
  }
  function renderSiswaTable() {
    const body = $('#w-table-body'); if (!body) return;
    body.replaceChildren();
    const q = ($('#w-search')?.value || '').trim().toLowerCase();
    const list = q ? SISWA_CACHE.filter(s => s.nis.toLowerCase().includes(q) || s.nama.toLowerCase().includes(q) || s.kelas.toLowerCase().includes(q)) : SISWA_CACHE;
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 6; td.className = 'empty-state'; td.textContent = q ? 'Tidak ada siswa yang cocok dengan pencarian.' : 'Belum ada siswa.';
      tr.appendChild(td); body.appendChild(tr); return;
    }
    list.forEach(s => {
      const tr = document.createElement('tr');
      tr.dataset.siswaNis = s.nis;
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      const status = String(s.status || 'Aktif');
      const isAktif = status.toUpperCase() === 'AKTIF';
      tr.append(cell(s.nis, 'font-semibold'), cell(s.nisn || '—', 'text-gray-500'), cell(s.nama), cell(s.kelas || '—', 'center'));
      const st = document.createElement('td'); st.className = 'center';
      const badge = document.createElement('span');
      badge.className = 'badge ' + (isAktif ? 'badge-ok' : status.toUpperCase() === 'LULUS' ? 'badge-neutral' : 'badge-warn');
      badge.textContent = status;
      st.appendChild(badge); tr.appendChild(st);
      const act = document.createElement('td'); act.className = 'center';
      act.appendChild(makeIconBtn({ icon: 'fa-pen', title: 'Ubah data ' + s.nama, ariaLabel: 'Ubah data siswa ' + s.nama, action: 'editSiswa', dataset: { nis: s.nis } }));
      tr.appendChild(act);
      body.appendChild(tr);
    });
  }
  async function loadSiswaList(button) {
    const kelas = $('#w-kelas')?.value || '';
    if ($('#prtl-adm-body')) $('#prtl-adm-body').dataset.loaded = '';
    setBusy(button || $('[data-action="loadSiswaList"]'), true, 'Memuat…');
    try {
      SISWA_CACHE = await api('getSiswaList', { kelas }) || [];
      renderSiswaTable();
    } catch (e) { safeMsg('w-status', e.message, false); }
    finally { setBusy(button || $('[data-action="loadSiswaList"]'), false); }
  }
  async function editSiswa(button) {
    if (draftDirty.siswa && !(await draftConfirmLeave('siswa', 'Buang perubahan pada formulir data siswa?'))) return;
    const nis = button.dataset.nis;
    const found = SISWA_CACHE.find(s => s.nis === nis);
    if (found) {
      $('#w-nis').value = found.nis;
      $('#w-nisn').value = found.nisn || '';
      $('#w-nama').value = found.nama;
      siswaFormOptions(found.kelas || '', found.status || 'Aktif');
    } else {
      const row = $('#w-table-body tr[data-siswa-nis="' + CSS.escape(nis) + '"]');
      if (!row) return;
      const cells = row.children;
      $('#w-nis').value = cells[0].textContent;
      $('#w-nisn').value = cells[1].textContent === '—' ? '' : cells[1].textContent;
      $('#w-nama').value = cells[2].textContent;
      siswaFormOptions(cells[3].textContent === '—' ? '' : cells[3].textContent, cells[4]?.textContent || 'Aktif');
    }
    $('#w-nis').readOnly = true;
    switchSiswaTab('form', true);
    draftSetBaseline('siswa');
    draftOfferRestore('siswa');
    $('#w-nama').focus();
    toast('Mode ubah siswa ' + nis + '. NIS dikunci.', true);
  }
  function resetSiswaForm() {
    $('#w-nis').value = ''; $('#w-nisn').value = ''; $('#w-nama').value = '';
    $('#w-nis').readOnly = false;
    siswaFormOptions('', 'Aktif');
    $('#draft-banner-siswa')?.classList.add('hidden');
    draftCommitSaved('siswa');
    draftSetBaseline('siswa');
    $('#w-nis').focus();
  }
  async function saveSiswa(button) {
    const nis = $('#w-nis').value.trim();
    const kelas = $('#w-kelas-input').value;
    const status = $('#w-status-input')?.value || 'Aktif';
    if (!nis || !$('#w-nama').value.trim() || !kelas) return safeMsg('w-status', 'Isi NIS, nama, dan kelas.', false);
    const editing = $('#w-nis').readOnly;
    const row = { nis, nisn: $('#w-nisn').value.trim(), nama: $('#w-nama').value.trim(), kelas, status };
    if (editing) row.originalNis = nis;
    setBusy(button || $('[data-action="saveSiswa"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveSiswa', { rows: [row] });
      draftCommitSaved('siswa');
      safeMsg('w-status', 'Tersimpan (' + r.added + ' tambah, ' + r.updated + ' ubah).', true);
      resetSiswaForm(); await Promise.all([loadSiswaList(), refreshInitialData()]);
    } catch (e) { safeMsg('w-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveSiswa"]'), false); }
  }

  // ---------------------------------------------- Operator: promosi kelas
  function promotionOptions() {
    const classes = DATA.kelas || [];
    const asal = $('#pr-asal'); if (asal) setOptions(asal, classes, '-Pilih Kelas Asal-');
    const tujuan = $('#pr-tujuan');
    if (tujuan) {
      setOptions(tujuan, classes, '-Pilih Tujuan-');
      const opt = document.createElement('option');
      opt.value = 'Lulus'; opt.textContent = 'Lulus (tandai kelulusan)';
      tujuan.appendChild(opt);
    }
  }
  async function previewPromotion(button) {
    const asal = $('#pr-asal').value, tujuan = $('#pr-tujuan').value;
    if (!asal || !tujuan) return safeMsg('pr-status', 'Pilih kelas asal dan tujuan terlebih dahulu.', false);
    if (tujuan === asal) return safeMsg('pr-status', 'Kelas tujuan sama dengan kelas asal.', false);
    setBusy(button || $('[data-action="previewPromotion"]'), true, 'Menyiapkan pratinjau…');
    try {
      const data = await api('getSiswaList', { kelas: asal });
      const body = $('#pr-table-body'); body.replaceChildren();
      const toLulus = tujuan.toUpperCase() === 'LULUS';
      let aktif = 0, lulus = 0;
      if (!data.length) {
        const tr = document.createElement('tr'); const td = document.createElement('td');
        td.colSpan = 5; td.className = 'empty-state'; td.textContent = 'Tidak ada siswa di kelas ini.';
        tr.appendChild(td); body.appendChild(tr);
      }
      data.forEach(s => {
        const isLulus = String(s.status || 'Aktif').toUpperCase() === 'LULUS';
        isLulus ? lulus++ : aktif++;
        const tr = document.createElement('tr');
        tr.dataset.prNis = s.nis;
        tr.dataset.prLulus = isLulus ? '1' : '0';
        const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
        const pick = document.createElement('td'); pick.className = 'center';
        if (!isLulus) {
          const cb = document.createElement('input');
          cb.type = 'checkbox'; cb.checked = true; cb.dataset.prPick = '1';
          cb.setAttribute('aria-label', 'Ikut promosi — ' + s.nama);
          cb.addEventListener('change', updatePromotionSummary);
          pick.appendChild(cb);
        } else {
          pick.textContent = '—';
        }
        tr.append(pick, cell(s.nis), cell(s.nama), cell(asal), cell(isLulus ? 'Lulus' : 'Aktif', 'center'));
        body.appendChild(tr);
      });
      $('#pr-preview').classList.remove('hidden');
      updatePromotionSummary();
      safeMsg('pr-status', 'Pratinjau siap. Hilangkan centang untuk mengecualikan siswa.', true);
    } catch (e) { safeMsg('pr-status', e.message, false); }
    finally { setBusy(button || $('[data-action="previewPromotion"]'), false); }
  }
  function promoSelectAll() {
    $$('#pr-table-body input[data-pr-pick]').forEach(cb => { cb.checked = true; });
    updatePromotionSummary();
  }
  function promoClearAll() {
    $$('#pr-table-body input[data-pr-pick]').forEach(cb => { cb.checked = false; });
    updatePromotionSummary();
  }
  function updatePromotionSummary() {
    const rows = [...document.querySelectorAll('#pr-table-body tr[data-pr-nis]')];
    const aktif = rows.filter(r => r.dataset.prLulus === '0');
    const pilih = aktif.filter(r => { const cb = r.querySelector('input'); return cb && cb.checked; });
    const toLulus = ($('#pr-tujuan').value || '').toUpperCase() === 'LULUS';
    $('#pr-summary').textContent =
      'Kelas ' + ($('#pr-asal').value || '?') + ' → ' + ($('#pr-tujuan').value || '?') +
      ' · aktif: ' + aktif.length +
      ' · ikut: ' + pilih.length +
      ' · dikecualikan: ' + (aktif.length - pilih.length) +
      ' · sudah lulus: ' + (rows.length - aktif.length) +
      (toLulus ? ' · NIS & kelas tidak berubah' : ' · NIS tidak berubah');
  }
  async function commitPromotion(button) {
    const asal = $('#pr-asal').value, tujuan = $('#pr-tujuan').value;
    if (!asal || !tujuan) return safeMsg('pr-status', 'Pilih kelas asal dan tujuan.', false);
    if (tujuan === asal) return safeMsg('pr-status', 'Kelas tujuan sama dengan kelas asal.', false);
    const rows = [...document.querySelectorAll('#pr-table-body tr[data-pr-nis]')];
    if (!rows.length) return safeMsg('pr-status', 'Jalankan Pratinjau terlebih dahulu.', false);
    const aktif = rows.filter(r => r.dataset.prLulus === '0');
    const ikut = aktif.filter(r => { const cb = r.querySelector('input'); return cb && cb.checked; }).map(r => r.dataset.prNis);
    const exclude = aktif.filter(r => !ikut.includes(r.dataset.prNis)).map(r => r.dataset.prNis);
    if (!ikut.length) return safeMsg('pr-status', 'Tidak ada siswa yang dipilih.', false);
    const ke = tujuan === 'Lulus' ? 'ditandai LULUS (kelas & NIS tetap)' : 'dipindah ke kelas ' + tujuan;
    const pesan = 'Kelas ' + asal + ': ' + ikut.length + ' siswa ' + ke + '.\n' +
      'Dikecualikan: ' + exclude.length + ' · sudah lulus: ' + (rows.length - aktif.length) + '.\n\n' +
      'NIS tidak berubah, jadi nilai & absensi tetap terhubung.\n' +
      'Cetak rapor periode lama SEBELUM melanjutkan.\n\nLanjutkan?';
    if (!await confirmBar(pesan, 'Jalankan Promosi')) return;
    setBusy(button || $('[data-action="commitPromotion"]'), true, 'Memproses…');
    try {
      const r = await api('promoteClassStudents', { kelasAsal: asal, tujuan, exclude });
      safeMsg('pr-status', r.diproses + ' diproses, ' + r.dikecualikan + ' dikecualikan, ' + r.sudahLulus + ' sudah lulus.', true);
      $('#pr-preview').classList.add('hidden');
      await Promise.all([loadSiswaList(), refreshInitialData()]);
    } catch (e) { safeMsg('pr-status', e.message, false); }
    finally { setBusy(button || $('[data-action="commitPromotion"]'), false); }
  }

  // ------------------------------------------------ Operator: akun & role
  function renderRoleCheckGrid(containerSel, cbClass, rolesList, selectedRoles) {
    const grid = $(containerSel); if (!grid) return;
    const sel = new Set(Array.isArray(selectedRoles) ? selectedRoles : []);
    grid.replaceChildren();
    (rolesList || []).forEach(r => {
      const lbl = document.createElement('label');
      lbl.className = 'role-check-pill';
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.className = cbClass; cb.value = r;
      cb.checked = sel.has(r);
      const span = document.createElement('span');
      span.textContent = r;
      lbl.append(cb, span);
      grid.appendChild(lbl);
    });
  }
  function generateRandomPasswordClient(len) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    let out = '';
    for (let i = 0; i < (len || 12); i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
    return out;
  }
  function genNewAccountPass() {
    if ($('#ak-new-pass')) $('#ak-new-pass').value = generateRandomPasswordClient(12);
  }
  function genTempResetPass() {
    if ($('#ak-temp')) $('#ak-temp').value = generateRandomPasswordClient(12);
  }
  function syncAccountEditFieldsByUsername(rawName) {
    if (!ADMIN_CACHE || !Array.isArray(ADMIN_CACHE.accounts)) return;
    const uname = String(rawName || '').trim().toLowerCase();
    if (!uname) return;
    const found = ADMIN_CACHE.accounts.find(a => String(a.username || '').trim().toLowerCase() === uname);
    if (!found) return;
    const rolesArr = (found.roles && found.roles.length) ? found.roles : (found.role ? [found.role] : []);
    if ($('#ak-kelas')) $('#ak-kelas').value = found.kelas || '';
    const setSel = new Set(rolesArr);
    $$('#ak-edit-roles-grid .ak-edit-role-cb').forEach(cb => { cb.checked = setSel.has(cb.value); });
  }
  function populatePasswordCallout(box, prefixTxt, passTxt, suffixTxt) {
    if (!box) return;
    box.replaceChildren();
    box.append(prefixTxt);
    const code = document.createElement('code'); code.textContent = passTxt;
    const cp = document.createElement('button');
    cp.type = 'button'; cp.className = 'btn-secondary btn-xs ml-2';
    cp.textContent = 'Salin';
    cp.addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(passTxt).then(() => toast('Password disalin ke clipboard.', true)).catch(() => {});
      }
    });
    box.append(code, cp, suffixTxt);
    box.classList.remove('hidden');
  }
  function renderAccountsTable() {
    const body = $('#ak-table-body'); if (!body || !ADMIN_CACHE) return;
    body.replaceChildren();
    const q = ($('#ak-search')?.value || '').trim().toLowerCase();
    const list = q ? ADMIN_CACHE.accounts.filter(a => {
      const rTxt = (a.roles && a.roles.length ? a.roles.join(' ') : a.role || '').toLowerCase();
      return a.username.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || rTxt.includes(q) || a.kelas.toLowerCase().includes(q);
    }) : ADMIN_CACHE.accounts;
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 6; td.className = 'empty-state'; td.textContent = 'Tidak ada akun yang cocok.';
      tr.appendChild(td); body.appendChild(tr); return;
    }
    list.forEach(a => {
      const tr = document.createElement('tr');
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      const isSelf = a.username.toLowerCase() === USER.username.toLowerCase();
      const isActive = a.active !== false;
      const rolesArr = (a.roles && a.roles.length) ? a.roles : (a.role ? [a.role] : []);
      const blockedByRole = USER.role === 'Operator' && rolesArr.includes('Admin');
      const lockEdit = isSelf || blockedByRole;
      const rolesTd = document.createElement('td'); rolesTd.className = 'center';
      rolesArr.forEach(r => {
        const b = document.createElement('span');
        b.className = 'badge badge-neutral mr-1 mb-0.5';
        b.textContent = r;
        rolesTd.appendChild(b);
      });
      tr.append(cell(a.username, 'font-semibold'), cell(a.name, 'text-gray-500'), rolesTd, cell(a.kelas || '—', 'center'));
      const st = document.createElement('td'); st.className = 'center';
      const sb = document.createElement('span');
      sb.className = 'badge ' + (isActive ? 'badge-ok' : 'badge-bad');
      sb.textContent = isActive ? 'Aktif' : 'Nonaktif';
      st.appendChild(sb); tr.appendChild(st);
      const act = document.createElement('td'); act.className = 'center';
      const wrap = document.createElement('div'); wrap.className = 'flex items-center justify-center gap-1.5';
      const btn = makeIconBtn({
        icon: 'fa-user-pen',
        title: isSelf ? 'Akun sendiri tidak bisa diubah/reset' : (blockedByRole ? 'Operator tidak dapat mengubah akun Admin' : 'Ubah peran & reset password akun ' + a.username),
        disabled: lockEdit
      });
      btn.addEventListener('click', () => {
        if ($('#ak-username')) $('#ak-username').value = a.username;
        if ($('#ak-role-user')) $('#ak-role-user').value = a.username;
        if ($('#ak-kelas')) $('#ak-kelas').value = a.kelas || '';
        const setSel = new Set(rolesArr);
        $$('#ak-edit-roles-grid .ak-edit-role-cb').forEach(cb => { cb.checked = setSel.has(cb.value); });
        $('#ak-temp-result')?.classList.add('hidden');
        $('#ak-new-result')?.classList.add('hidden');
        switchAkunTab('edit', true);
        toast('Akun ' + a.username + ' dimuat ke formulir Ubah Peran & Reset.', true);
      });
      const resetBtn = makeIconBtn({
        icon: 'fa-key',
        title: isSelf ? 'Akun sendiri tidak bisa direset' : (blockedByRole ? 'Operator tidak dapat mereset akun Admin' : 'Reset password akun ' + a.username),
        disabled: lockEdit
      });
      resetBtn.addEventListener('click', () => {
        if ($('#ak-username')) $('#ak-username').value = a.username;
        $('#ak-temp-result')?.classList.add('hidden');
        switchAkunTab('reset', true);
        toast('Akun ' + a.username + ' siap direset passwordnya.', true);
      });
      const tgl = makeIconBtn({
        className: 'btn-secondary btn-icon-only ' + (isActive ? 'btn-icon-warn' : 'btn-icon-ok'),
        icon: isActive ? 'fa-user-slash' : 'fa-user-check',
        title: blockedByRole ? 'Operator tidak dapat menonaktifkan akun Admin' : (isActive ? 'Nonaktifkan akun ' + a.username : 'Aktifkan akun ' + a.username),
        action: 'toggleUserActive',
        dataset: { username: a.username, nextActive: isActive ? '0' : '1' },
        disabled: lockEdit
      });
      wrap.append(btn, resetBtn, tgl); act.appendChild(wrap); tr.appendChild(act);
      body.appendChild(tr);
    });
  }
  function renderAssignmentsTable() {
    const plBody = $('#pl-table-body'); if (!plBody || !ADMIN_CACHE) return;
    plBody.replaceChildren();
    const q = ($('#pl-search')?.value || '').trim().toLowerCase();
    const list = q ? ADMIN_CACHE.assignments.filter(a => a.username.toLowerCase().includes(q) || a.kelas.toLowerCase().includes(q) || a.kodeMapel.toLowerCase().includes(q)) : ADMIN_CACHE.assignments;
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 4; td.className = 'empty-state'; td.textContent = q ? 'Tidak ada penugasan cocok.' : 'Belum ada penugasan.';
      tr.appendChild(td); plBody.appendChild(tr); return;
    }
    list.forEach(a => {
      const tr = document.createElement('tr');
      [a.username, a.kelas, a.kodeMapel].forEach((v, i) => { const td = document.createElement('td'); td.className = i === 0 ? 'font-semibold' : ''; td.textContent = v; tr.appendChild(td); });
      const act = document.createElement('td'); act.className = 'center';
      act.appendChild(makeIconBtn({ className: 'btn-secondary btn-icon-only btn-icon-danger', icon: 'fa-trash-alt', title: 'Hapus penugasan ' + a.username + ' (' + a.kodeMapel + ' ' + a.kelas + ')', action: 'deleteAssignment', dataset: { username: a.username, kelas: a.kelas, kodeMapel: a.kodeMapel } }));
      tr.appendChild(act);
      plBody.appendChild(tr);
    });
  }
  function renderMapelMasterTable() {
    const body = $('#mp-table-body'); if (!body || !ADMIN_CACHE) return;
    body.replaceChildren();
    const q = ($('#mp-search')?.value || '').trim().toLowerCase();
    const src = ADMIN_CACHE.mapelList || [];
    const list = q ? src.filter(m => m.kode.toLowerCase().includes(q) || m.nama.toLowerCase().includes(q) || m.kelas.toLowerCase().includes(q) || mapelTampilLabel(m.tampilRapor).toLowerCase().includes(q)) : src;
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 6; td.className = 'empty-state'; td.textContent = 'Belum ada mata pelajaran.';
      tr.appendChild(td); body.appendChild(tr);
      renderMapelBulkBar();
      return;
    }
    list.forEach(m => {
      const trEl = document.createElement('tr');
      const trCode = normalizeMapelTampilRapor(m.tampilRapor);
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      trEl.append(cell(m.kode, 'font-semibold'), cell(m.nama), cell(m.kelas, 'center'));
      const phaseTd = document.createElement('td'); phaseTd.className = 'center';
      const badge = document.createElement('span');
      badge.className = 'badge ' + (trCode === 'STS' ? 'badge-warn' : trCode === 'SAS' ? 'badge-info' : 'badge-neutral');
      badge.textContent = mapelTampilLabel(trCode);
      phaseTd.appendChild(badge);
      trEl.append(phaseTd, cell(String(m.kkm ?? 80), 'center'));
      const act = document.createElement('td'); act.className = 'center';
      const wrap = document.createElement('div'); wrap.className = 'flex items-center justify-center gap-1.5';
      const ed = makeIconBtn({ icon: 'fa-pen', title: 'Ubah mapel ' + m.nama + ' (' + m.kelas + ')', action: 'editMapel', dataset: { kode: m.kode, nama: m.nama, kelas: m.kelas, kkm: String(m.kkm ?? 80), tampilRapor: trCode } });
      const del = makeIconBtn({ className: 'btn-secondary btn-icon-only btn-icon-danger', icon: 'fa-trash-alt', title: 'Hapus mapel ' + m.nama + ' (' + m.kelas + ')', action: 'deleteMapel', dataset: { kode: m.kode, kelas: m.kelas } });
      wrap.append(ed, del); act.appendChild(wrap); trEl.appendChild(act);
      body.appendChild(trEl);
    });
    renderMapelBulkBar();
  }
  function getMapelBulkModeMap() {
    const byKode = new Map();
    const src = (ADMIN_CACHE && ADMIN_CACHE.mapelList) || [];
    src.forEach(m => {
      if (!m.kode) return;
      if (!byKode.has(m.kode)) byKode.set(m.kode, { kode: m.kode, nama: m.nama, modes: new Set() });
      byKode.get(m.kode).modes.add(normalizeMapelTampilRapor(m.tampilRapor));
    });
    return byKode;
  }
  function syncMapelBulkSelect() {
    const kode = $('#mp-bulk-kode')?.value || '';
    const bulkTampil = $('#mp-bulk-tampil');
    if (!kode || !bulkTampil) return;
    const entry = getMapelBulkModeMap().get(kode);
    if (!entry) return;
    const modes = [...entry.modes];
    bulkTampil.value = modes.length === 1 ? modes[0] : 'SEMUA';
  }
  function renderMapelBulkBar() {
    if (!ADMIN_CACHE) return;
    const byKode = getMapelBulkModeMap();
    const sel = $('#mp-bulk-kode');
    if (sel) {
      const prev = sel.value || '';
      const opts = [...byKode.values()].sort((a, b) => a.nama.localeCompare(b.nama)).map(x => {
        const modeTxt = x.modes.size === 1 ? mapelTampilLabel([...x.modes][0]) : 'Campuran';
        return [x.kode, x.kode + ' — ' + x.nama + ' (' + modeTxt + ')'];
      });
      setOptions(sel, opts, '-Pilih Mapel-');
      if (prev && byKode.has(prev)) sel.value = prev;
      syncMapelBulkSelect();
    }
    const pills = $('#mp-phase-pills');
    if (pills) {
      pills.replaceChildren();
      const stsOnly = [], sasOnly = [];
      byKode.forEach(x => {
        if (x.modes.has('STS') && !x.modes.has('SEMUA') && !x.modes.has('SAS')) stsOnly.push(x.kode + ' (' + x.nama + ')');
        if (x.modes.has('SAS') && !x.modes.has('SEMUA') && !x.modes.has('STS')) sasOnly.push(x.kode + ' (' + x.nama + ')');
      });
      const addPill = (label, cls) => {
        const sp = document.createElement('span');
        sp.className = 'badge ' + cls;
        sp.textContent = label;
        pills.appendChild(sp);
      };
      addPill('Hanya STS: ' + (stsOnly.length ? stsOnly.join(', ') : 'Belum ada'), stsOnly.length ? 'badge-warn' : 'badge-neutral');
      addPill('Hanya SAS: ' + (sasOnly.length ? sasOnly.join(', ') : 'Belum ada'), sasOnly.length ? 'badge-info' : 'badge-neutral');
    }
  }
  function renderEkstraMasterTable() {
    const body = $('#ex-table-body'); if (!body || !ADMIN_CACHE) return;
    body.replaceChildren();
    const list = ADMIN_CACHE.ekstrakurikuler || [];
    if (!list.length) {
      const tr = document.createElement('tr'); const td = document.createElement('td');
      td.colSpan = 4; td.className = 'empty-state'; td.textContent = 'Belum ada ekstrakurikuler.';
      tr.appendChild(td); body.appendChild(tr); return;
    }
    list.forEach(ex => {
      const tr = document.createElement('tr');
      const cell = (v, cls) => { const td = document.createElement('td'); td.className = cls || ''; td.textContent = v; return td; };
      tr.append(cell(ex.kode, 'font-semibold'), cell(ex.nama), buildEkstraDescCell(ex.deskripsi, ex.rules));
      const act = document.createElement('td'); act.className = 'center';
      const wrap = document.createElement('div'); wrap.className = 'flex items-center justify-center gap-1.5';
      const ed = makeIconBtn({ icon: 'fa-pen', title: 'Ubah ' + ex.nama, action: 'editEkstraMaster', dataset: { kode: ex.kode, nama: ex.nama, deskripsi: ex.deskripsi || '' } });
      const del = makeIconBtn({ className: 'btn-secondary btn-icon-only btn-icon-danger', icon: 'fa-trash-alt', title: 'Hapus ' + ex.nama, action: 'deleteEkstraMaster', dataset: { kode: ex.kode } });
      wrap.append(ed, del); act.appendChild(wrap); tr.appendChild(act);
      body.appendChild(tr);
    });
  }
  async function loadAccounts(opts) {
    try {
      const data = await api('getAssignmentList');
      ADMIN_CACHE = data;
      window.__PLOT_MAPEL = data.mapel;
      renderAccountsTable();
      renderAssignmentsTable();
      renderMapelMasterTable();
      renderEkstraMasterTable();
      const activeAccounts = data.accounts.filter(a => a.active !== false);
      const teachingAccounts = activeAccounts.filter(a => {
        const rs = (a.roles && a.roles.length) ? a.roles : [a.role];
        return rs.includes('Guru Mapel');
      });
      const plAccountPool = teachingAccounts.length ? teachingAccounts : activeAccounts;
      const users = plAccountPool.map(a => [a.username, a.username + ' — ' + a.name + ' (' + ((a.roles && a.roles.length) ? a.roles.join(', ') : a.role) + ')']);
      const usersFull = activeAccounts.map(a => [a.username, a.username + ' — ' + a.name + ' (' + ((a.roles && a.roles.length) ? a.roles.join(', ') : a.role) + ')']);
      const dlUsers = $('#ak-users-datalist');
      if (dlUsers) {
        dlUsers.replaceChildren();
        activeAccounts.forEach(a => {
          const o = document.createElement('option');
          o.value = a.username;
          o.textContent = a.name + ' (' + ((a.roles && a.roles.length) ? a.roles.join(', ') : a.role) + ')';
          dlUsers.appendChild(o);
        });
      }
      const dlClasses = $('#mp-classes-datalist');
      if (dlClasses) {
        dlClasses.replaceChildren();
        (data.classes || []).forEach(c => {
          const o = document.createElement('option');
          o.value = c;
          dlClasses.appendChild(o);
        });
      }
      const keepPl = !!(opts && opts.preservePlSelects);
      const plUser = $('#pl-user'), plKelas = $('#pl-kelas'), plMapel = $('#pl-mapel');
      const prevPlUser = keepPl && plUser ? plUser.value : '';
      const prevPlKelas = keepPl && plKelas ? plKelas.value : '';
      if (plUser) {
        setOptions(plUser, users, '-Pilih Guru Mapel-');
        if (prevPlUser && plAccountPool.some(a => a.username === prevPlUser)) plUser.value = prevPlUser;
      }
      if (plKelas) {
        setOptions(plKelas, data.classes, '-Pilih Kelas-');
        if (prevPlKelas && (data.classes || []).indexOf(prevPlKelas) >= 0) plKelas.value = prevPlKelas;
      }
      if (plMapel) {
        const list = (prevPlKelas && data.mapel && data.mapel[prevPlKelas]) || [];
        setOptions(plMapel, list.map(m => [m.kode, m.kode + ' — ' + m.nama]), '-Pilih Mapel-');
      }
      const isOpSession = !!(USER && USER.role === 'Operator');
      const rawRoles = data.roles || ['Guru Mapel', 'Wali Kelas', 'Waka Kesiswaan', 'Waka Kurikulum', 'Operator', 'Admin'];
      const rolesList = isOpSession ? rawRoles.filter(r => r !== 'Admin') : rawRoles;
      const mergeAccounts = activeAccounts.filter(a => {
        if (!isOpSession) return true;
        const aRoles = (a.roles && a.roles.length) ? a.roles : [a.role];
        if (aRoles.includes('Admin')) return false;
        return String(a.username || '').trim().toLowerCase() !== String(USER.username || '').trim().toLowerCase();
      });
      const mergeUsersFull = mergeAccounts.map(a => [a.username, a.username + ' — ' + a.name + ' (' + ((a.roles && a.roles.length) ? a.roles.join(', ') : a.role) + ')']);
      const curEditSel = $$('#ak-edit-roles-grid .ak-edit-role-cb:checked').map(cb => cb.value);
      const curNewSel = $$('#ak-new-roles-grid .ak-new-role-cb:checked').map(cb => cb.value);
      renderRoleCheckGrid('#ak-edit-roles-grid', 'ak-edit-role-cb', rolesList, curEditSel);
      renderRoleCheckGrid('#ak-new-roles-grid', 'ak-new-role-cb', rolesList, curNewSel.length ? curNewSel : ['Guru Mapel']);
      const akKelas = $('#ak-kelas');
      if (akKelas) {
        const prevAkKelas = akKelas.value || '';
        setOptions(akKelas, data.classes, '-Tanpa Kelas-');
        if (prevAkKelas) akKelas.value = prevAkKelas;
      }
      const akNewKelas = $('#ak-new-kelas');
      if (akNewKelas) {
        const prevNewKelas = akNewKelas.value || '';
        setOptions(akNewKelas, data.classes, '-Tanpa Kelas-');
        if (prevNewKelas) akNewKelas.value = prevNewKelas;
      }
      const mergePri = $('#ak-merge-pri'); if (mergePri) setOptions(mergePri, mergeUsersFull, '-Pilih Akun Utama-');
      const mergeSec = $('#ak-merge-sec'); if (mergeSec) setOptions(mergeSec, mergeUsersFull, '-Pilih Akun Ganda-');
      populateStudentClassSelects(data.classes);
    } catch (e) { toast(e.message, false); }
  }
  async function createUserAccount(button) {
    const username = $('#ak-new-user')?.value.trim() || '';
    const name = $('#ak-new-name')?.value.trim() || '';
    const roles = $$('#ak-new-roles-grid .ak-new-role-cb:checked').map(cb => cb.value);
    const kelas = $('#ak-new-kelas')?.value || '';
    const temporaryPassword = $('#ak-new-pass')?.value || '';
    if (!username || !name || !roles.length) return safeMsg('ak-new-status', 'Lengkapi username, nama, dan pilih minimal 1 role.', false);
    if (roles.includes('Wali Kelas') && !kelas) return safeMsg('ak-new-status', 'Role Wali Kelas wajib memilih kelas wali.', false);
    if (temporaryPassword.length < 10) return safeMsg('ak-new-status', 'Password awal minimal 10 karakter.', false);
    setBusy(button || $('[data-action="createUserAccount"]'), true, 'Membuat akun…');
    try {
      const r = await api('createUserAccount', { username, name, roles, role: roles[0], kelas, temporaryPassword });
      const roleTxt = (r.roles && r.roles.length) ? r.roles.join(' + ') : r.role;
      safeMsg('ak-new-status', 'Akun ' + r.username + ' berhasil dibuat.', true);
      populatePasswordCallout(
        $('#ak-new-result'),
        'Akun baru ' + r.username + ' (' + roleTxt + ') dibuat dengan password awal: ',
        r.temporaryPassword,
        ' — sampaikan secara aman; user wajib ganti saat login pertama.'
      );
      $('#ak-new-user').value = ''; $('#ak-new-name').value = ''; $('#ak-new-pass').value = '';
      if ($('#ak-new-kelas')) $('#ak-new-kelas').value = '';
      $$('#ak-new-roles-grid .ak-new-role-cb').forEach(cb => { cb.checked = cb.value === 'Guru Mapel'; });
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('ak-new-status', e.message, false); }
    finally { setBusy(button || $('[data-action="createUserAccount"]'), false); }
  }
  async function toggleUserActive(button) {
    const username = button?.dataset?.username || '';
    const nextActive = button?.dataset?.nextActive === '1';
    if (!username) return;
    const msg = nextActive ? 'Aktifkan kembali akun "' + username + '"?' : 'Nonaktifkan akun "' + username + '"? User akan langsung keluar dari sesi aktifnya.';
    if (!await confirmBar(msg, nextActive ? 'Aktifkan' : 'Nonaktifkan')) return;
    setBusy(button, true, 'Memproses…');
    try {
      await api('setUserActive', { username, active: nextActive });
      safeMsg('ak-status', 'Akun ' + username + ' sekarang ' + (nextActive ? 'Aktif' : 'Nonaktif') + '.', true);
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('ak-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  async function resetAccountFlag(button) {
    const username = $('#ak-username').value.trim();
    if (!username) return safeMsg('ak-status', 'Isi akun target.', false);
    if (!await confirmBar('Tandai akun "' + username + '" wajib ganti password saat login berikutnya?', 'Tandai')) return;
    setBusy(button || $('[data-action="resetAccountFlag"]'), true, 'Menandai…');
    try { await api('resetAccount', { username, mode: 'flag' }); $('#ak-temp-result')?.classList.add('hidden'); safeMsg('ak-status', 'Akun ditandai wajib reset.', true); await loadAccounts(); }
    catch (e) { safeMsg('ak-status', e.message, false); }
    finally { setBusy(button || $('[data-action="resetAccountFlag"]'), false); }
  }
  async function resetAccountTemp(button) {
    const username = $('#ak-username').value.trim();
    const temp = $('#ak-temp').value || '';
    if (!username) return safeMsg('ak-status', 'Isi akun target.', false);
    if (temp.length < 10) return safeMsg('ak-status', 'Password sementara minimal 10 karakter.', false);
    if (!await confirmBar('Setel password sementara untuk "' + username + '"? Password tampil sekali — salin sekarang.', 'Setel Password')) return;
    setBusy(button || $('[data-action="resetAccountTemp"]'), true, 'Menyetel…');
    try {
      const r = await api('resetAccount', { username, mode: 'temporary', temporaryPassword: temp });
      safeMsg('ak-status', 'Password sementara disetel — salin sekarang (tidak bisa dilihat lagi).', true);
      populatePasswordCallout(
        $('#ak-temp-result'),
        'Password sementara untuk ' + r.username + ': ',
        r.temporaryPassword,
        ' — catat dan sampaikan secara aman, lalu minta ia menggantinya saat login.'
      );
      $('#ak-temp').value = '';
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('ak-status', e.message, false); }
    finally { setBusy(button || $('[data-action="resetAccountTemp"]'), false); }
  }
  async function saveUserAccount(button) {
    const username = $('#ak-role-user').value.trim();
    const roles = $$('#ak-edit-roles-grid .ak-edit-role-cb:checked').map(cb => cb.value);
    const kelas = $('#ak-kelas').value;
    if (!username || !roles.length) return safeMsg('ak-edit-status', 'Isi akun target dan centang minimal 1 role.', false);
    if (roles.includes('Wali Kelas') && !kelas) return safeMsg('ak-edit-status', 'Role Wali Kelas wajib memilih kelas wali.', false);
    setBusy(button || $('[data-action="saveUserAccount"]'), true, 'Menyimpan…');
    try {
      const r = await api('updateUserAccount', { username, roles, role: roles[0], kelas });
      const rTxt = (r.roles && r.roles.length) ? r.roles.join(' + ') : r.role;
      safeMsg('ak-edit-status', 'Akun ' + r.username + ' → ' + rTxt + (r.kelas ? ' (' + r.kelas + ')' : '') + '.', true);
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('ak-edit-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveUserAccount"]'), false); }
  }
  async function mergeUserAccounts(button) {
    const primaryUsername = $('#ak-merge-pri')?.value || '';
    const secondaryUsername = $('#ak-merge-sec')?.value || '';
    if (!primaryUsername || !secondaryUsername) return safeMsg('ak-merge-status', 'Pilih Akun Utama dan Akun Ganda yang akan digabung.', false);
    if (primaryUsername.toLowerCase() === secondaryUsername.toLowerCase()) return safeMsg('ak-merge-status', 'Pilih dua akun yang berbeda.', false);
    const msg = 'Gabungkan seluruh peran, kelas wali, dan penugasan mapel dari "' + secondaryUsername + '" ke "' + primaryUsername + '"? Akun "' + secondaryUsername + '" akan otomatis dinonaktifkan.';
    if (!await confirmBar(msg, 'Gabungkan Akun')) return;
    setBusy(button || $('[data-action="mergeUserAccounts"]'), true, 'Menggabungkan…');
    try {
      const r = await api('mergeUserAccounts', { primaryUsername, secondaryUsername });
      const rTxt = (r.roles && r.roles.length) ? r.roles.join(' + ') : '';
      safeMsg('ak-merge-status', 'Akun digabungkan ke ' + r.username + ' (' + rTxt + (r.kelas ? ' · Wali ' + r.kelas : '') + '). ' + (r.movedAssignments || 0) + ' penugasan dipindah; ' + r.deactivated + ' dinonaktifkan.', true);
      if (USER && primaryUsername.toLowerCase() === String(USER.username || '').toLowerCase()) {
        if (Array.isArray(r.roles) && r.roles.length) USER.roles = r.roles;
        if (r.kelas !== undefined) USER.waliKelasOf = r.kelas;
        const tok = window.ERAPOR && window.ERAPOR.getToken ? window.ERAPOR.getToken() : '';
        if (tok) setSession(tok, USER);
        updateIdentityUi();
        renderSidebarMenuOnly(USER.role);
      }
      await loadAccounts({ preservePlSelects: true });
      await refreshInitialData();
    } catch (e) { safeMsg('ak-merge-status', e.message, false); }
    finally { setBusy(button || $('[data-action="mergeUserAccounts"]'), false); }
  }

  // ------------------------------------------------ Operator: penugasan & master kurikulum
  function switchPlotTab(tab) {
    activePlotTab = ['mapel', 'ekstra'].indexOf(tab) >= 0 ? tab : 'asg';
    $('#view-plot-asg')?.classList.toggle('hidden', activePlotTab !== 'asg');
    $('#view-plot-mapel')?.classList.toggle('hidden', activePlotTab !== 'mapel');
    $('#view-plot-ekstra')?.classList.toggle('hidden', activePlotTab !== 'ekstra');
    $('#plot-tab-asg')?.setAttribute('aria-selected', String(activePlotTab === 'asg'));
    $('#plot-tab-mapel')?.setAttribute('aria-selected', String(activePlotTab === 'mapel'));
    $('#plot-tab-ekstra')?.setAttribute('aria-selected', String(activePlotTab === 'ekstra'));
    scheduleTabSync();
  }
  async function saveAssignment(button) {
    const username = $('#pl-user').value, kelas = $('#pl-kelas').value, kodeMapel = $('#pl-mapel').value;
    if (!username || !kelas || !kodeMapel) return safeMsg('pl-status', 'Lengkapi username, kelas, dan mapel.', false);
    setBusy(button || $('[data-action="saveAssignment"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveAssignment', { rows: [{ username, kelas, kodeMapel }] });
      safeMsg('pl-status', 'Penugasan ditambahkan (' + r.added + ').', true);
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('pl-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveAssignment"]'), false); }
  }
  async function deleteAssignment(button) {
    const { username, kelas, kodeMapel } = button?.dataset || {};
    if (!username || !kelas || !kodeMapel) return;
    if (!await confirmBar('Hapus penugasan ' + username + ' pada ' + kodeMapel + ' kelas ' + kelas + '?', 'Hapus Penugasan')) return;
    setBusy(button, true, 'Menghapus…');
    try {
      await api('deleteAssignment', { username, kelas, kodeMapel });
      safeMsg('pl-status', 'Penugasan dihapus.', true);
      await loadAccounts({ preservePlSelects: true });
    } catch (e) { safeMsg('pl-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function editMapel(button) {
    const { kode, nama, kelas, kkm, tampilRapor } = button?.dataset || {};
    editingMapelOrigin = { kode, kelas };
    $('#mp-kode').value = kode || '';
    $('#mp-nama').value = nama || '';
    $('#mp-kelas').value = kelas || '';
    if ($('#mp-tampil')) $('#mp-tampil').value = normalizeMapelTampilRapor(tampilRapor);
    $('#mp-kkm').value = kkm || '80';
    $('#mp-nama').focus();
    $('#mp-nama').closest('.filter-bar')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    toast('Mode ubah mapel ' + kode + ' (' + kelas + ').', true);
  }
  function resetMapelForm() {
    editingMapelOrigin = null;
    $('#mp-kode').value = ''; $('#mp-nama').value = ''; $('#mp-kelas').value = '';
    if ($('#mp-tampil')) $('#mp-tampil').value = 'SEMUA';
    $('#mp-kkm').value = '80';
  }
  async function saveMapel(button) {
    const kode = $('#mp-kode')?.value.trim() || '', nama = $('#mp-nama')?.value.trim() || '', kelas = $('#mp-kelas')?.value.trim() || '', kkm = $('#mp-kkm')?.value;
    const tampilRapor = normalizeMapelTampilRapor($('#mp-tampil')?.value || 'SEMUA');
    if (!kode || !nama || !kelas) return safeMsg('mp-status', 'Isi kode, nama mapel, dan kelas.', false);
    const row = { kode, nama, kelas, kkm: kkm === '' ? '' : Number(kkm), tampilRapor };
    if (editingMapelOrigin) { row.originalKode = editingMapelOrigin.kode; row.originalKelas = editingMapelOrigin.kelas; }
    setBusy(button || $('[data-action="saveMapel"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveMapel', { rows: [row] });
      safeMsg('mp-status', 'Mapel tersimpan (' + r.added + ' tambah, ' + r.updated + ' ubah).', true);
      resetMapelForm();
      await Promise.all([loadAccounts(), refreshInitialData()]);
    } catch (e) { safeMsg('mp-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveMapel"]'), false); }
  }
  async function saveMapelTampilRaporBulk(button) {
    const kode = $('#mp-bulk-kode')?.value || '';
    const tampilRapor = normalizeMapelTampilRapor($('#mp-bulk-tampil')?.value || 'SEMUA');
    if (!kode) return safeMsg('mp-bulk-status', 'Pilih mata pelajaran terlebih dahulu.', false);
    setBusy(button || $('[data-action="saveMapelTampilRaporBulk"]'), true, 'Menerapkan…');
    try {
      const r = await api('saveMapelTampilRapor', { kode, tampilRapor });
      safeMsg('mp-bulk-status', 'Aturan ' + kode + ' → ' + mapelTampilLabel(tampilRapor) + ' diterapkan (' + (r.updated || 0) + ' baris diperbarui).', true);
      await Promise.all([loadAccounts(), refreshInitialData()]);
    } catch (e) { safeMsg('mp-bulk-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveMapelTampilRaporBulk"]'), false); }
  }
  async function deleteMapel(button) {
    const { kode, kelas } = button?.dataset || {};
    if (!kode || !kelas) return;
    if (!await confirmBar('Hapus mata pelajaran ' + kode + ' untuk kelas ' + kelas + '?', 'Hapus Mapel')) return;
    setBusy(button, true, 'Menghapus…');
    try {
      await api('deleteMapel', { kode, kelas });
      if (editingMapelOrigin && editingMapelOrigin.kode === kode && editingMapelOrigin.kelas === kelas) resetMapelForm();
      safeMsg('mp-status', 'Mapel ' + kode + ' (' + kelas + ') dihapus.', true);
      await Promise.all([loadAccounts(), refreshInitialData()]);
    } catch (e) { safeMsg('mp-status', e.message, false); }
    finally { setBusy(button, false); }
  }
  function editEkstraMaster(button) {
    const { kode, nama, deskripsi } = button?.dataset || {};
    const cached = (ADMIN_CACHE && ADMIN_CACHE.ekstrakurikuler || []).find(x => String(x.kode || '').toUpperCase() === String(kode || '').toUpperCase());
    editingEkstraOrigin = kode || '';
    $('#ex-kode').value = kode || ''; $('#ex-nama').value = nama || '';
    if ($('#ex-deskripsi')) $('#ex-deskripsi').value = deskripsi || (cached && cached.deskripsi) || '';
    renderEkstraRulesList('ex-rules-list', (cached && cached.rules) || []);
    $('#ex-nama').focus();
    $('#ex-nama').closest('.filter-bar')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function resetEkstraForm() {
    editingEkstraOrigin = null;
    $('#ex-kode').value = ''; $('#ex-nama').value = '';
    if ($('#ex-deskripsi')) $('#ex-deskripsi').value = '';
    renderEkstraRulesList('ex-rules-list', []);
  }
  async function saveEkstraMaster(button) {
    const kode = $('#ex-kode')?.value.trim() || '', nama = $('#ex-nama')?.value.trim() || '', deskripsi = $('#ex-deskripsi')?.value.trim() || '';
    const rules = collectEkstraRules('ex-rules-list');
    if (!kode || !nama) return safeMsg('ex-master-status', 'Isi kode dan nama ekstrakurikuler.', false);
    const ruleErr = validateEkstraRulesClient(rules);
    if (ruleErr) return safeMsg('ex-master-status', ruleErr, false);
    setBusy(button || $('[data-action="saveEkstraMaster"]'), true, 'Menyimpan…');
    try {
      await api('saveEkstrakurikuler', { kode, nama, deskripsi, rules, originalKode: editingEkstraOrigin || '' });
      safeMsg('ex-master-status', 'Ekstrakurikuler ' + kode + ' tersimpan.', true);
      resetEkstraForm();
      await Promise.all([loadAccounts(), refreshInitialData()]);
    } catch (e) { safeMsg('ex-master-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveEkstraMaster"]'), false); }
  }
  async function deleteEkstraMaster(button) {
    const kode = button?.dataset?.kode || '';
    if (!kode) return;
    if (!await confirmBar('Hapus master ekstrakurikuler ' + kode + '?', 'Hapus Ekstra')) return;
    setBusy(button, true, 'Menghapus…');
    try {
      await api('deleteEkstrakurikuler', { kode });
      if (editingEkstraOrigin && editingEkstraOrigin === kode) resetEkstraForm();
      safeMsg('ex-master-status', 'Ekstrakurikuler ' + kode + ' dihapus.', true);
      await Promise.all([loadAccounts(), refreshInitialData()]);
    } catch (e) { safeMsg('ex-master-status', e.message, false); }
    finally { setBusy(button, false); }
  }

  // ------------------------------------------------ Kesiapan Sistem & Audit Log
  async function renderReadinessInto(targetId, button) {
    const box = document.getElementById(targetId); if (!box) return;
    setBusy(button, true, 'Memeriksa…');
    try {
      const r = await api('getSystemReadiness', {});
      box.replaceChildren();
      const summary = document.createElement('div');
      summary.className = 'callout mb-3';
      const perStr = r.periodeAktif ? (r.periodeAktif.semester + ' ' + r.periodeAktif.tahunAjaran) : 'BELUM DITETAPKAN';
      summary.textContent = 'Periode Aktif: ' + perStr + ' · Kelas: ' + r.totalClasses + ' · Siswa Aktif: ' + r.activeStudents +
        ' · Tanpa NISN: ' + r.missingNisn + ' · Akun Belum Reset Password: ' + r.legacyPasswordCount +
        ' · Mapel Tanpa Guru: ' + (r.unassignedMapels || []).length;
      box.appendChild(summary);
      const wrap = document.createElement('div'); wrap.className = 'table-wrap';
      const tbl = document.createElement('table'); tbl.className = 'data-table';
      const mark = ok => '<span class="badge ' + (ok ? 'badge-ok' : 'badge-bad') + '">' + (ok ? 'Siap' : 'Belum') + '</span>';
      if (GOOGLE_DOCS_TEMPLATE_HIDDEN) {
        tbl.innerHTML = '<thead><tr><th>Kelas</th><th>Wali Kelas</th><th class="center">Format Cetak Rapor</th></tr></thead>';
        const tb = document.createElement('tbody');
        (r.perClass || []).forEach(c => {
          const tr = document.createElement('tr');
          tr.innerHTML = '<td class="font-semibold">' + esc(c.kelas) + '</td><td>' + esc(c.waliKelas || '— Belum ada —') + '</td>' +
            '<td class="center"><span class="badge badge-ok">HTML A4 Siap</span></td>';
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
      } else {
        tbl.innerHTML = '<thead><tr><th>Kelas</th><th>Wali Kelas</th><th class="center">STS TTD</th><th class="center">STS Non-TTD</th><th class="center">SAS TTD</th><th class="center">SAS Non-TTD</th></tr></thead>';
        const tb = document.createElement('tbody');
        (r.perClass || []).forEach(c => {
          const tr = document.createElement('tr');
          tr.innerHTML = '<td class="font-semibold">' + esc(c.kelas) + '</td><td>' + esc(c.waliKelas || '— Belum ada —') + '</td>' +
            '<td class="center">' + mark(c.templates.stsSigned) + '</td>' +
            '<td class="center">' + mark(c.templates.stsUnsigned) + '</td>' +
            '<td class="center">' + mark(c.templates.sasSigned) + '</td>' +
            '<td class="center">' + mark(c.templates.sasUnsigned) + '</td>';
          tb.appendChild(tr);
        });
        tbl.appendChild(tb);
      }
      wrap.appendChild(tbl); box.appendChild(wrap);
      if (r.waliConflicts && r.waliConflicts.length) {
        const cWarn = document.createElement('div'); cWarn.className = 'callout warn mt-2';
        cWarn.textContent = 'Konflik Wali Kelas ganda: ' + r.waliConflicts.map(w => w.kelas + ' (' + (w.users || []).join(' & ') + ')').join('; ');
        box.appendChild(cWarn);
      }
      if (r.unassignedMapels && r.unassignedMapels.length) {
        const warn = document.createElement('div'); warn.className = 'callout bad mt-2';
        const previewList = r.unassignedMapels.slice(0, 15).map(m => m.kode + ' (' + m.kelas + ')').join(', ');
        warn.textContent = 'Mapel belum ada penugasan guru (' + r.unassignedMapels.length + '): ' + previewList + (r.unassignedMapels.length > 15 ? '' : '.');
        if (r.unassignedMapels.length > 15) {
          const det = document.createElement('details'); det.className = 'mt-1.5 text-xs';
          const sum = document.createElement('summary'); sum.className = 'cursor-pointer font-semibold';
          sum.textContent = 'Lihat seluruh ' + r.unassignedMapels.length + ' mapel tanpa guru';
          const full = document.createElement('div'); full.className = 'mt-1';
          full.textContent = r.unassignedMapels.map(m => m.kode + ' (' + m.kelas + ')').join(', ');
          det.append(sum, full);
          warn.appendChild(det);
        }
        box.appendChild(warn);
      }
      box.classList.remove('hidden');
    } catch (e) { toast(e.message, false); }
    finally { setBusy(button, false); }
  }
  function loadSystemReadiness(button) { return renderReadinessInto('sys-readiness-area', button); }
  function loadSystemReadinessMonitor(button) { return renderReadinessInto('mon-readiness-area', button); }
  function formatAuditTimestampWib(raw) {
    const s = String(raw || '').trim();
    if (!s) return '-';
    const d = new Date(s);
    if (isNaN(d.getTime())) return s.replace('T', ' ').slice(0, 19);
    try {
      const parts = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: false
      }).format(d);
      return parts + ' WIB';
    } catch (_) {
      return new Date(d.getTime() + 7 * 3600000).toISOString().replace('T', ' ').slice(0, 19) + ' WIB';
    }
  }
  async function loadAuditLogs(button) {
    const wrap = $('#audit-log-wrap'), body = $('#audit-table-body');
    if (!wrap || !body) return;
    setBusy(button || $('[data-action="loadAuditLogs"]'), true, 'Memuat…');
    try {
      const logs = await api('getAuditLogs', { limit: 100 });
      body.replaceChildren();
      if (!logs || !logs.length) {
        const tr = document.createElement('tr'); const td = document.createElement('td');
        td.colSpan = 6; td.className = 'empty-state'; td.textContent = 'Belum ada catatan aktivitas.';
        tr.appendChild(td); body.appendChild(tr);
      } else {
        logs.forEach(l => {
          const tr = document.createElement('tr');
          [formatAuditTimestampWib(l.timestamp), l.username, l.role, l.action, l.target, l.detail].forEach(v => {
            const td = document.createElement('td'); td.textContent = v; tr.appendChild(td);
          });
          body.appendChild(tr);
        });
      }
      wrap.classList.remove('hidden');
    } catch (e) { toast(e.message, false); }
    finally { setBusy(button || $('[data-action="loadAuditLogs"]'), false); }
  }

  // ------------------------------------------------ Waka: rekap progres
  function buildProgressGroupRow(it, labelKey, subKey) {
    const li = document.createElement('li'); li.className = 'status-row';
    const left = document.createElement('div');
    const name = document.createElement('span'); name.className = 'name'; name.textContent = it[labelKey];
    left.appendChild(name);
    if (subKey && it[subKey]) {
      const sub = document.createElement('div'); sub.className = 'text-meta';
      sub.textContent = Array.isArray(it[subKey]) ? it[subKey].join(', ') : String(it[subKey]) + (it.kelas ? ' · ' + it.kelas : '');
      left.appendChild(sub);
    }
    const right = document.createElement('div'); right.style.cssText = 'display:flex;align-items:center;gap:.5rem';
    const badge = document.createElement('span');
    badge.className = 'badge ' + (it.persen === 100 ? 'badge-ok' : it.persen >= 70 ? 'badge-warn' : 'badge-bad');
    badge.textContent = it.persen + '%';
    const detail = document.createElement('span'); detail.className = 'mono text-meta';
    detail.textContent = it.terisi + '/' + it.total;
    right.append(badge, detail);
    li.append(left, right);
    return li;
  }
  function progressGroup(title, items, labelKey, subKey) {
    const card = document.createElement('div'); card.className = 'status-card';
    const head = document.createElement('div'); head.className = 'status-card-head';
    const t = document.createElement('span'); t.textContent = title;
    const cnt = document.createElement('span'); cnt.className = 'notion-col-count'; cnt.textContent = items.length + ' entri';
    head.appendChild(t); head.appendChild(cnt); card.appendChild(head);
    const done = items.filter(it => Number(it.persen) >= 100);
    const pending = items.filter(it => Number(it.persen) < 100);
    if (pending.length) {
      const ul = document.createElement('ul');
      pending.forEach(it => ul.appendChild(buildProgressGroupRow(it, labelKey, subKey)));
      card.appendChild(ul);
    } else if (done.length) {
      const allOk = document.createElement('div');
      allOk.className = 'status-all-done';
      allOk.innerHTML = '<i class="fas fa-check-circle" aria-hidden="true"></i><span>Semua entri pada kelompok ini sudah 100%</span>';
      card.appendChild(allOk);
    }
    if (done.length) {
      card.appendChild(createCollapsibleDoneSection(
        done.length,
        { show: 'Lihat Selesai 100%', hide: 'Sembunyikan Selesai 100%' },
        it => buildProgressGroupRow(it, labelKey, subKey),
        done,
        false
      ));
    }
    return card;
  }
  /** Grup mapel: SATU baris agregat per mapel + rincian per kelas yang SELALU
   *  terlihat di bawahnya (tanpa tombol lipat — keputusan desain pemilik). */
  function progressSubjectGroup(title, items) {
    const card = document.createElement('div'); card.className = 'status-card';
    const head = document.createElement('div'); head.className = 'status-card-head';
    const t = document.createElement('span'); t.textContent = title;
    const cnt = document.createElement('span'); cnt.className = 'notion-col-count'; cnt.textContent = items.length + ' mapel';
    head.appendChild(t); head.appendChild(cnt); card.appendChild(head);
    const ul = document.createElement('ul');
    items.forEach(m => {
      const li = document.createElement('li');
      li.style.cssText = 'padding:.6rem 1rem;border-bottom:1px solid var(--border)';
      // baris agregat
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:.75rem';
      const left = document.createElement('div');
      const name = document.createElement('span'); name.className = 'name'; name.textContent = m.nama;
      const code = document.createElement('span');
      code.className = 'mono text-meta';
      code.style.marginLeft = '.5rem';
      code.textContent = m.kode;
      left.append(name, code);
      const right = document.createElement('div');
      right.style.cssText = 'display:flex;align-items:center;gap:.5rem';
      const badge = document.createElement('span');
      badge.className = 'badge ' + (m.persen === 100 ? 'badge-ok' : m.persen >= 70 ? 'badge-warn' : 'badge-bad');
      badge.textContent = m.persen + '%';
      const detail = document.createElement('span');
      detail.className = 'mono text-meta';
      detail.textContent = m.terisi + '/' + m.total;
      right.append(badge, detail);
      row.append(left, right);
      li.appendChild(row);
      // rincian per kelas — selalu terlihat
      const list = document.createElement('ul');
      list.style.cssText = 'list-style:none;margin:.35rem 0 0;padding:0 0 0 .9rem;border-left:2px solid var(--border)';
      (m.perKelas || []).forEach(pk => {
        const sub = document.createElement('li');
        sub.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:.75rem;padding:.18rem 0;font-size:.8125rem;color:var(--ink-2)';
        const kl = document.createElement('span'); kl.textContent = pk.kelas;
        const rightSub = document.createElement('span');
        rightSub.style.cssText = 'display:flex;align-items:center;gap:.5rem';
        const b = document.createElement('span');
        b.className = 'badge ' + (pk.persen === 100 ? 'badge-ok' : pk.persen >= 70 ? 'badge-warn' : 'badge-bad');
        b.textContent = pk.persen + '%';
        const d = document.createElement('span');
        d.className = 'mono text-meta';
        d.textContent = pk.terisi + '/' + pk.total;
        rightSub.append(b, d);
        sub.append(kl, rightSub);
        list.appendChild(sub);
      });
      li.appendChild(list);
      ul.appendChild(li);
    });
    card.appendChild(ul);
    return card;
  }
  async function loadProgressSummary(button) {
    const semester = $('#sum-sem').value, tahunAjaran = $('#sum-thn').value;
    if (!semester || !tahunAjaran) return toast('Pilih semester dan tahun.', false);
    setBusy(button || $('[data-action="loadProgressSummary"]'), true, 'Memuat rekap…');
    const sumArea = $('#sum-area');
    if (sumArea) sumArea.innerHTML = '<div class="lg:col-span-2">' + buildSkeletonHtml('cards', 2) + '</div>';
    try {
      const d = await api('getProgressSummary', { semester, tahunAjaran });
      CURRENT_PROGRESS_DATA = d;
      const area = $('#sum-area'); area.replaceChildren();
      if (!d.kelas.length && !d.mapel.length && !d.guru.length) { area.textContent = 'Belum ada data untuk periode ini.'; return; }
      // Ringkasan keseluruhan (sel terisi / sel mungkin) di atas.
      if (d.ringkas && d.ringkas.total >= 0) {
        const box = document.createElement('div');
        box.className = 'stat-card';
        box.style.marginBottom = '1rem';
        const lbl = document.createElement('p'); lbl.className = 'label'; lbl.textContent = 'Rekap Seluruh Kelas (' + (d.fase === 'sas' ? 'SAS' : 'STS') + ')';
        const val = document.createElement('p'); val.className = 'value';
        val.textContent = d.ringkas.persen + '%';
        const det = document.createElement('p');
        det.className = 'text-meta';
        det.style.margin = '.2rem 0 0';
        det.textContent = d.ringkas.terisi + ' dari ' + d.ringkas.total + ' sel terisi' +
          (d.ringkas.unmatched ? ' · ' + d.ringkas.unmatched + ' baris nilai di luar hitungan' : '');
        box.append(lbl, val, det);
        area.appendChild(box);
      }
      area.append(
        progressGroup('Per Kelas', d.kelas, 'kelas'),
        progressSubjectGroup('Per Mata Pelajaran', d.mapel),
        progressGroup('Per Guru', d.guru, 'username', 'mapel')
      );
    } catch (e) {
      const area = $('#sum-area'); if (area) area.replaceChildren();
      toast(e.message, false);
    }
    finally { setBusy(button || $('[data-action="loadProgressSummary"]'), false); }
  }
  function exportProgressExcel() {
    if (!CURRENT_PROGRESS_DATA) return toast('Muat Rekap Progres terlebih dahulu.', false);
    const d = CURRENT_PROGRESS_DATA;
    const wb = XLSX.utils.book_new();
    const sKelas = [['Kelas', 'Terisi', 'Total', 'Persen (%)'], ...(d.kelas || []).map(k => [k.kelas, k.terisi, k.total, k.persen])];
    const sMapel = [['Kode', 'Mata Pelajaran', 'Terisi', 'Total', 'Persen (%)'], ...(d.mapel || []).map(m => [m.kode, m.nama, m.terisi, m.total, m.persen])];
    const sGuru = [['Username', 'Mapel', 'Terisi', 'Total', 'Persen (%)'], ...(d.guru || []).map(g => [g.username, (g.mapel || []).join(', '), g.terisi, g.total, g.persen])];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sKelas), 'Per Kelas');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sMapel), 'Per Mapel');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sGuru), 'Per Guru');
    XLSX.writeFile(wb, 'rekap-progres-' + d.semester + '-' + d.tahunAjaran.replace('/', '-') + '.xlsx');
  }

  // ----------------------- Fase 1: Pengaturan Sekolah & Bobot Per-Periode Aktif
  function toInputDateYmd(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const jsMatch = s.match(/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\s+(\d{4})\b/);
    if (jsMatch) {
      const mMap = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
      const mm = mMap[jsMatch[1].toLowerCase()];
      const dd = Number(jsMatch[2]) < 10 ? '0' + Number(jsMatch[2]) : String(Number(jsMatch[2]));
      if (mm) return jsMatch[3] + '-' + mm + '-' + dd;
    }
    const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (slashMatch) {
      const dd = Number(slashMatch[1]) < 10 ? '0' + Number(slashMatch[1]) : String(Number(slashMatch[1]));
      const mm = Number(slashMatch[2]) < 10 ? '0' + Number(slashMatch[2]) : String(Number(slashMatch[2]));
      return slashMatch[3] + '-' + mm + '-' + dd;
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
      const d = new Date(s);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
        return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
      }
    }
    return '';
  }
  function populateSettingsAndWeightForms() {
    const s = DATA.settings || {};
    const setVal = (id, v) => { const el = $('#' + id); if (el) el.value = v || ''; };
    setVal('set-nama', s.namaSekolah || 'SMPIT Darul Fikri Sidoarjo');
    setVal('set-npsn', s.npsn || '');
    setVal('set-kota', s.kotaTerbit || 'Sidoarjo');
    setVal('set-alamat', s.alamatSekolah || '');
    setVal('set-kepala', s.kepalaSekolah || '');
    setVal('set-nip', s.nipKepala || '');
    setVal('set-tgl-sts-ganjil', toInputDateYmd(s.tanggalRaporStsGanjil));
    setVal('set-tgl-sts-genap', toInputDateYmd(s.tanggalRaporStsGenap));
    setVal('set-tgl-ganjil', s.tanggalRaporGanjil || '');
    setVal('set-tgl-genap', s.tanggalRaporGenap || '');
    setVal('set-btq-codes', s.btqMapelCodes || 'BTQ');
    if ($('#set-periode-mode')) $('#set-periode-mode').value = ['STS', 'SAS'].includes(String(s.periodePenilaianMode || '').toUpperCase()) ? String(s.periodePenilaianMode).toUpperCase() : 'AUTO';
    if ($('#set-refleksi')) $('#set-refleksi').value = s.enableRefleksiSiswa === 'true' ? 'true' : 'false';
    const isAdmin = !!(USER && USER.role === 'Admin');
    $('#set-sikap-wrap')?.classList.toggle('hidden', !isAdmin);
    $('#set-kok-wrap')?.classList.toggle('hidden', !isAdmin);
    $('#set-skala-kok-wrap')?.classList.toggle('hidden', !isAdmin);
    if ($('#set-enable-sikap')) $('#set-enable-sikap').value = s.enablePenilaianSikap === 'false' ? 'false' : 'true';
    if ($('#set-enable-kokurikuler')) $('#set-enable-kokurikuler').value = s.enableKokurikuler === 'false' ? 'false' : 'true';
    if ($('#set-skala-kokurikuler')) $('#set-skala-kokurikuler').value = String(s.skalaKokurikuler || '').toUpperCase() === 'KEMENDIKDASMEN' ? 'KEMENDIKDASMEN' : 'PREDIKAT';
    if ($('#set-mnt-mode')) $('#set-mnt-mode').value = s.maintenanceMode === 'true' ? 'true' : 'false';
    setVal('set-mnt-msg', s.maintenanceMessage || '');
    updateMaintenanceBannerUi();

    const aktif = (DATA.periode || {}).aktif;
    const lbl = $('#bw-period-label');
    if (lbl) lbl.textContent = aktif ? (aktif.semester + ' ' + aktif.tahunAjaran) : 'Periode aktif belum ditetapkan';
    const w = aktif ? getPeriodWeightConfig(aktif.semester, aktif.tahunAjaran) : { mode: 'STANDARD', uh: 40, sts: 25, sas: 25, proyek: 10 };
    if ($('#bw-mode')) $('#bw-mode').value = w.mode === 'CUSTOM' ? 'CUSTOM' : 'STANDARD';
    if ($('#bw-uh')) $('#bw-uh').value = w.mode === 'CUSTOM' ? (w.uh ?? 40) : 40;
    if ($('#bw-sts')) $('#bw-sts').value = w.mode === 'CUSTOM' ? (w.sts ?? 25) : 25;
    if ($('#bw-sas')) $('#bw-sas').value = w.mode === 'CUSTOM' ? (w.sas ?? 25) : 25;
    if ($('#bw-proyek')) $('#bw-proyek').value = w.mode === 'CUSTOM' ? (w.proyek ?? 10) : 10;
    updateWeightPreviewUi();
  }
  function updateWeightPreviewUi() {
    const mode = $('#bw-mode')?.value || 'STANDARD';
    const grid = $('#bw-custom-grid');
    if (grid) grid.classList.toggle('hidden', mode !== 'CUSTOM');
    const preview = $('#bw-formula-preview');
    if (!preview) return;
    if (mode !== 'CUSTOM') {
      preview.classList.add('hidden');
      preview.textContent = '';
      return;
    }
    preview.classList.remove('hidden');
    const uh = Number($('#bw-uh')?.value || 0);
    const sts = Number($('#bw-sts')?.value || 0);
    const sas = Number($('#bw-sas')?.value || 0);
    const proyek = Number($('#bw-proyek')?.value || 0);
    const totalSts = uh + sts + proyek;
    const totalAkhir = uh + sts + sas + proyek;
    preview.textContent = 'Total bobot STS: ' + totalSts + ' (UH ' + uh + ' + STS ' + sts + (proyek > 0 ? ' + Proyek ' + proyek : '') + ') · Total bobot SAS: ' + totalAkhir + ' (UH ' + uh + ' + STS ' + sts + ' + SAS ' + sas + ' + Proyek ' + proyek + ')';
  }
  async function saveMaintenanceSettings(button) {
    const maintenanceMode = $('#set-mnt-mode')?.value === 'true' ? 'true' : 'false';
    const maintenanceMessage = $('#set-mnt-msg')?.value.trim() || '';
    if (maintenanceMode === 'true') {
      const ok = await confirmBar('Aktifkan Mode Pemeliharaan? Guru, Wali Kelas, dan Waka akan diblokir sementara dengan layar pemeliharaan (Admin/Operator dan Portal Orang Tua tetap dapat diakses).', 'Aktifkan Pemeliharaan');
      if (!ok) return;
    }
    setBusy(button || $('[data-action="saveMaintenanceSettings"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveSchoolSettings', { maintenanceMode, maintenanceMessage });
      DATA.settings = r.settings || Object.assign({}, DATA.settings, { maintenanceMode, maintenanceMessage });
      saveBootCache();
      updateMaintenanceBannerUi();
      safeMsg('mnt-set-status', maintenanceMode === 'true'
        ? 'Mode Pemeliharaan AKTIF. Akun guru sementara tidak dapat mengubah data; Portal Orang Tua tetap buka.'
        : 'Mode Pemeliharaan NONAKTIF. Semua akun guru dapat mengakses eRapor kembali.', true);
    } catch (e) { safeMsg('mnt-set-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveMaintenanceSettings"]'), false); }
  }
  async function saveSchoolSettings(button) {
    const payload = {
      namaSekolah: $('#set-nama')?.value.trim() || '',
      npsn: $('#set-npsn')?.value.trim() || '',
      kotaTerbit: $('#set-kota')?.value.trim() || '',
      alamatSekolah: $('#set-alamat')?.value.trim() || '',
      kepalaSekolah: $('#set-kepala')?.value.trim() || '',
      nipKepala: $('#set-nip')?.value.trim() || '',
      tanggalRaporStsGanjil: $('#set-tgl-sts-ganjil')?.value.trim() || '',
      tanggalRaporStsGenap: $('#set-tgl-sts-genap')?.value.trim() || '',
      tanggalRaporGanjil: $('#set-tgl-ganjil')?.value.trim() || '',
      tanggalRaporGenap: $('#set-tgl-genap')?.value.trim() || '',
      btqMapelCodes: $('#set-btq-codes')?.value.trim() || 'BTQ',
      periodePenilaianMode: $('#set-periode-mode')?.value || 'AUTO',
      enableRefleksiSiswa: $('#set-refleksi')?.value === 'true' ? 'true' : 'false'
    };
    if (USER && USER.role === 'Admin') {
      payload.enablePenilaianSikap = $('#set-enable-sikap')?.value === 'false' ? 'false' : 'true';
      payload.enableKokurikuler = $('#set-enable-kokurikuler')?.value === 'false' ? 'false' : 'true';
      payload.skalaKokurikuler = $('#set-skala-kokurikuler')?.value === 'PREDIKAT' ? 'PREDIKAT' : 'KEMENDIKDASMEN';
    }
    setBusy(button || $('[data-action="saveSchoolSettings"]'), true, 'Menyimpan…');
    try {
      const r = await api('saveSchoolSettings', payload);
      if (r && r.faseAktif) DATA.faseAktif = r.faseAktif;
      DATA.settings = Object.assign({}, DATA.settings, r.settings || payload);
      WORKBENCH_CACHE = null;
      // Profil skala bisa berubah → buang cache kokurikuler agar label tahap
      // dan bank narasi dimuat ulang dengan penamaan yang baru.
      KOKURIKULER_CACHE = null;
      saveBootCache();
      syncPhaseMenus();
      populateSettingsAndWeightForms();
      renderSidebarMenuOnly(USER.role);
      safeMsg('set-status', 'Pengaturan sekolah & sistem tersimpan.', true);
    } catch (e) { safeMsg('set-status', e.message, false); }
    finally { setBusy(button || $('[data-action="saveSchoolSettings"]'), false); }
  }
  async function savePeriodWeights(button) {
    const aktif = (DATA.periode || {}).aktif;
    if (!aktif) return safeMsg('bw-status', 'Tetapkan Periode Aktif terlebih dahulu di atas.', false);
    const mode = $('#bw-mode')?.value === 'CUSTOM' ? 'CUSTOM' : 'STANDARD';
    const payload = { semester: aktif.semester, tahunAjaran: aktif.tahunAjaran, mode };
    if (mode === 'CUSTOM') {
      payload.uh = Number($('#bw-uh')?.value || 0);
      payload.sts = Number($('#bw-sts')?.value || 0);
      payload.sas = Number($('#bw-sas')?.value || 0);
      payload.proyek = Number($('#bw-proyek')?.value || 0);
      const vals = [payload.uh, payload.sts, payload.sas, payload.proyek];
      if (vals.some(v => !Number.isFinite(v) || v < 0 || v > 100)) {
        return safeMsg('bw-status', 'Setiap bobot harus bernilai antara 0 sampai 100.', false);
      }
      if (payload.sts <= 0 || payload.sas <= 0) {
        return safeMsg('bw-status', 'Bobot STS dan SAS masing-masing harus lebih dari 0.', false);
      }
    }
    setBusy(button || $('[data-action="savePeriodWeights"]'), true, 'Menyimpan…');
    try {
      const r = await api('savePeriodWeights', payload);
      DATA.bobotPeriode = r.bobotPeriode || Object.assign({}, DATA.bobotPeriode, { [aktif.semester + '|' + aktif.tahunAjaran]: r.weight });
      saveBootCache();
      updateWeightPreviewUi();
      safeMsg('bw-status', 'Bobot periode ' + aktif.semester + ' ' + aktif.tahunAjaran + ' tersimpan. Periode arsip tetap memakai bobot historisnya.', true);
    } catch (e) { safeMsg('bw-status', e.message, false); }
    finally { setBusy(button || $('[data-action="savePeriodWeights"]'), false); }
  }

  // ---------------------------------------------------------------- Exports
  window.handleLogin=handleLogin;
  window.handleLogout=handleLogout;
  window.toggleSidebar=toggleSidebar;
  window.submitPasswordReset=submitPasswordReset;
  window.saveCapaian=saveCapaian;
  window.analyzeCapaianKaidah=analyzeCapaianKaidah;
  window.autoFixCapaianKaidah=autoFixCapaianKaidah;
  window.classifyWorkbenchTask=classifyWorkbenchTask;
  window.saveNilaiManual=saveNilaiManual;
  window.uploadNilai=uploadNilai;
  window.saveAbsen=saveAbsen;
  window.saveEkstra=saveEkstra;
  window.loadStatus=loadStatus;
  window.previewRapor=previewRapor;
  window.doPrint=doPrint;
  window.bulkPrint=bulkPrint;
  window.changePw=changePw;
  window.loadMonitoring=loadMonitoring;
  window.switchNilaiView=switchNilaiView;
  window.openHtmlPrintModal=openHtmlPrintModal;
  window.closeHtmlPrintModal=closeHtmlPrintModal;
  window.switchNilaiDocTab=switchNilaiDocTab;
  window.switchCapaianTab=switchCapaianTab;
  window.buildRaportSheetHtml=buildRaportSheetHtml;
  window.formatTahfidzSentenceClient=formatTahfidzSentenceClient;
  window.extractRowScores=extractRowScores;
  window.nav=nav;
  window.toast=toast;
  window.safeMsg=safeMsg;
  // Hanya untuk pengujian otomatis (lihat test_ui.py) — tidak dipakai UI.
  window.__eraporTest = {
    filterMemoWrite: filterMemoWrite_,
    filterMemoRead: filterMemoRead_,
    draftDirty: draftDirty,
    selectStable: selectStable,
    selectPrev: selectPrev,
    draftDefs: DRAFT_DEFS_,
    clearGradeDirty: () => { gradeDirty = false; updateDirtyIndicator(); }
  };
})();
