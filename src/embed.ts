import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FunPetWidget, type FunPetWidgetProps } from './components/FunPetWidget';
import widgetCssText from './components/FunPetWidget.css?inline';

export interface MountOptions extends Omit<FunPetWidgetProps, 'themes'> {
  target?: HTMLElement;
  theme?: string;
}

interface MountedHandle {
  unmount: () => void;
}

function mount(options: MountOptions = {}): MountedHandle {
  const hostParent = options.target ?? document.body;
  const host = document.createElement('div');
  host.dataset.hauntedPagePetHost = 'true';
  hostParent.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = widgetCssText;
  shadow.appendChild(styleEl);

  const appRootEl = document.createElement('div');
  shadow.appendChild(appRootEl);

  const root: Root = createRoot(appRootEl);
  root.render(
    React.createElement(FunPetWidget, {
      mode: options.mode ?? 'standalone',
      apiEndpoint: options.apiEndpoint,
      storagePrefix: options.storagePrefix ?? 'haunted_pet_',
      lang: options.lang ?? 'en',
      initialMuted: options.initialMuted ?? false,
      initialCollapsed: options.initialCollapsed,
      enableSimulation: options.enableSimulation ?? true,
      enableHotkey: options.enableHotkey ?? true,
      externalThemeId: options.theme && options.theme !== 'auto' ? options.theme : null,
      initialEdgeOffset: options.initialEdgeOffset ?? { bottom: 24, right: 20 },
    }),
  );

  return {
    unmount: () => {
      root.unmount();
      host.remove();
    },
  };
}

const api = { mount };
if (typeof window !== 'undefined') {
  (window as unknown as { HauntedPagePet?: typeof api }).HauntedPagePet = api;

  const currentScript = document.currentScript as HTMLScriptElement | null;
  const ds = currentScript?.dataset;

  const autoBoot = () => {
    if (document.querySelector('[data-haunted-page-pet-host]')) return;
    if (ds?.autoMount === 'false') return;
    mount({
      mode: ds?.mode === 'api' ? 'api' : 'standalone',
      apiEndpoint: ds?.apiEndpoint,
      lang: ds?.lang === 'zh' ? 'zh' : 'en',
      theme: ds?.theme,
      initialMuted: ds?.muted === 'true',
      initialCollapsed: ds?.collapsed === 'true' ? true : ds?.collapsed === 'false' ? false : undefined,
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoBoot, { once: true });
  } else {
    autoBoot();
  }
}

export { mount };
export default api;
