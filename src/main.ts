import './style.css';
import { WaterPosterEngine } from './engine/WaterPosterEngine';
import { TEMPLATES, TEMPLATE_ORDER, type TemplateId } from './engine/templates';

declare global {
  interface Window {
    __studio?: {
      engine: WaterPosterEngine;
      setTemplate: (id: TemplateId) => Promise<void>;
      setWordmark: (text: string) => void;
      setView: (view: 'poster' | 'full') => void;
      setClean: (clean: boolean) => void;
    };
  }
}

function init(): void {
  const canvas = document.getElementById('poster-canvas') as HTMLCanvasElement | null;
  const shell = document.getElementById('poster-shell') as HTMLElement | null;
  if (!canvas || !shell) return;

  const params = new URLSearchParams(window.location.search);
  const tplParam = params.get('template') as TemplateId | null;
  const initialTemplate: TemplateId =
    tplParam && TEMPLATE_ORDER.includes(tplParam) ? tplParam : 'mizuki';
  const customTextParam = params.get('text');
  const initialWordmark = customTextParam ?? TEMPLATES[initialTemplate].defaultWordmark;
  const initialView = params.get('view') === 'full' ? 'full' : 'poster';
  const initialClean = params.get('clean') === '1';

  const engine = new WaterPosterEngine({
    canvas,
    template: initialTemplate,
    wordmark: initialWordmark,
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      engine.refreshTypography();
    });
  }

  const tabButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-template]'));
  const wordmarkInput = document.getElementById('wordmark-input') as HTMLInputElement | null;
  const photoUpload = document.getElementById('photo-upload') as HTMLInputElement | null;
  const viewToggle = document.getElementById('view-toggle') as HTMLButtonElement | null;
  const cleanToggle = document.getElementById('clean-toggle') as HTMLButtonElement | null;
  const restoreBtn = document.getElementById('restore-bar-btn') as HTMLButtonElement | null;

  const editorialChrome = document.getElementById('editorial-chrome');
  const efStatement = document.getElementById('ef-statement');
  const efCopy = document.getElementById('ef-copy');
  const efCol1Title = document.getElementById('ef-col1-title');
  const efCol2Title = document.getElementById('ef-col2-title');
  const efCol1Links = [0, 1, 2].map((i) => document.getElementById(`ef-col1-a${i}`));
  const efCol2Links = [0, 1, 2].map((i) => document.getElementById(`ef-col2-a${i}`));

  const syncEditorialChrome = (id: TemplateId) => {
    const cfg = TEMPLATES[id];
    const ed = cfg.editorial;
    document.body.dataset.template = id;

    if (editorialChrome) {
      editorialChrome.style.setProperty('--ef-ink', ed.inkColor);
      editorialChrome.style.setProperty('--ef-muted', ed.mutedColor);
      editorialChrome.style.setProperty('--ef-hover', ed.hoverColor);
      editorialChrome.style.setProperty('--ef-stmt-font', ed.statementFont);
      editorialChrome.style.setProperty('--ef-stmt-style', ed.statementItalic ? 'italic' : 'normal');
      const isMono = ed.statementFont.includes('mono');
      editorialChrome.style.setProperty('--ef-stmt-size', isMono ? '10.5px' : '16.5px');
      editorialChrome.style.setProperty('--ef-stmt-track', isMono ? '0.07em' : '0');
    }
    if (efStatement) efStatement.textContent = ed.statement;
    if (efCopy) efCopy.textContent = ed.copyright;
    if (efCol1Title) efCol1Title.textContent = ed.col1Title;
    if (efCol2Title) efCol2Title.textContent = ed.col2Title;
    efCol1Links.forEach((a, idx) => {
      if (a && ed.col1Links[idx]) a.textContent = ed.col1Links[idx];
    });
    efCol2Links.forEach((a, idx) => {
      if (a && ed.col2Links[idx]) a.textContent = ed.col2Links[idx];
    });

    for (const btn of tabButtons) {
      const active = btn.dataset.template === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }

    requestAnimationFrame(() => engine.resize());
  };

  const setTemplate = async (id: TemplateId) => {
    const cfg = TEMPLATES[id];
    syncEditorialChrome(id);
    if (wordmarkInput) {
      wordmarkInput.value = cfg.defaultWordmark;
    }
    await engine.setTemplate(id, cfg.defaultWordmark, false);
  };

  const setWordmark = (text: string) => {
    const cfg = TEMPLATES[engine.getTemplateId()];
    const clean = text.trim() || cfg.defaultWordmark;
    engine.setWordmark(clean);
  };

  const setView = (view: 'poster' | 'full') => {
    document.body.dataset.view = view;
    if (viewToggle) {
      viewToggle.textContent = view === 'poster' ? 'FULL' : '3:4';
    }
    requestAnimationFrame(() => engine.resize());
  };

  const setClean = (clean: boolean) => {
    document.body.dataset.clean = String(clean);
    if (restoreBtn) {
      restoreBtn.hidden = !clean;
    }
    requestAnimationFrame(() => engine.resize());
  };

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      const id = btn.dataset.template as TemplateId | undefined;
      if (id && TEMPLATE_ORDER.includes(id)) {
        void setTemplate(id);
      }
    });
  }

  if (wordmarkInput) {
    wordmarkInput.value = initialWordmark;
    wordmarkInput.addEventListener('input', () => {
      setWordmark(wordmarkInput.value);
    });
  }

  if (photoUpload) {
    photoUpload.addEventListener('change', () => {
      const file = photoUpload.files?.[0];
      if (file) {
        void engine.setCustomImage(file);
      }
    });
  }

  shell.addEventListener('dragover', (e) => {
    e.preventDefault();
  });
  shell.addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void engine.setCustomImage(file);
    }
  });

  if (viewToggle) {
    viewToggle.addEventListener('click', () => {
      const next = document.body.dataset.view === 'full' ? 'poster' : 'full';
      setView(next);
    });
  }

  if (cleanToggle) {
    cleanToggle.addEventListener('click', () => setClean(true));
  }

  if (restoreBtn) {
    restoreBtn.addEventListener('click', () => setClean(false));
  }

  window.addEventListener('keydown', (e) => {
    if (document.activeElement === wordmarkInput) return;
    if (e.key === 'h' || e.key === 'H') {
      setClean(document.body.dataset.clean !== 'true');
    } else if (e.key >= '1' && e.key <= '5') {
      const id = TEMPLATE_ORDER[Number(e.key) - 1];
      if (id) void setTemplate(id);
    }
  });

  syncEditorialChrome(initialTemplate);
  setView(initialView);
  setClean(initialClean);

  window.__studio = {
    engine,
    setTemplate,
    setWordmark,
    setView,
    setClean,
  };
}

init();
