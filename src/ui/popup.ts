import { Setting, setIcon } from 'obsidian';
import type { PluginManifest } from 'obsidian';
import type PluginsTogglePlugin from '../main';

export class PluginsTogglePopup {
  plugin: PluginsTogglePlugin;
  containerEl!: HTMLElement;
  private closeHandler!: (e: MouseEvent) => void;
  private keydownHandler!: (e: KeyboardEvent) => void;
  private showAll = false;
  private refocusShowAll = false;

  constructor(plugin: PluginsTogglePlugin) {
    this.plugin = plugin;
  }

  private getShownIds(manifests: Record<string, PluginManifest>): string[] {
    const byName = (a: string, b: string) =>
      (manifests[a]?.name || a).localeCompare(manifests[b]?.name || b);

    if (this.showAll) {
      return Object.keys(manifests).sort(byName);
    }

    return Object.entries(this.plugin.settings.managedPlugins)
      .filter(([_, entry]) => entry.toggle)
      .map(([id]) => id)
      .filter((id) => manifests[id])
      .sort(byName);
  }

  open() {
    this.containerEl = document.body.createDiv({ cls: 'plugins-toggle-popup' });
    this.containerEl.style.setProperty('--plugins-toggle-popup-scale', String(this.plugin.settings.popupScale ?? 1));

    this.render();

    this.containerEl.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      this.containerEl.addClass('keyboard-nav');
      const toggles = this.containerEl.querySelectorAll('.checkbox-container');
      if (toggles.length === 0) return;
      const idx = Array.from(toggles).indexOf(document.activeElement as HTMLElement);
      const next = e.key === 'ArrowDown'
        ? (idx + 1) % toggles.length
        : (idx - 1 + toggles.length) % toggles.length;
      (toggles[next] as HTMLElement)?.focus();
    });

    this.closeHandler = (e: MouseEvent) => {
      if (this.containerEl && !this.containerEl.contains(e.target as Node)) {
        this.close();
      }
    };

    this.keydownHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        this.close();
      }
    };

    window.setTimeout(() => {
      document.addEventListener('click', this.closeHandler);
    }, 0);
    document.addEventListener('keydown', this.keydownHandler);
  }

  private render() {
    this.containerEl.empty();

    const manifests = this.plugin.appInternal.plugins.manifests;
    const enabledPlugins = this.plugin.appInternal.plugins.enabledPlugins;

    const ids = this.getShownIds(manifests);

    if (ids.length === 0) {
      this.containerEl.createEl('p', {
        text: this.showAll ? 'No plugins found.' : 'No plugins selected. Configure in settings.',
      });
    }

    for (const id of ids) {
      const manifest: Partial<PluginManifest> = manifests[id] ?? {};
      const isEnabled = enabledPlugins.has(id);

      const setting = new Setting(this.containerEl)
        .setName(manifest.name || id);

      const gearIcon = setting.controlEl.createSpan({ cls: 'plugins-toggle-gear' });
      setIcon(gearIcon, 'settings');
      gearIcon.setAttribute('aria-label', 'Plugin settings');
      gearIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        const setting = this.plugin.appInternal.setting;
        setting.open();
        setting.openTabById(id);
        this.close();
      });

      setting.addToggle((toggle) =>
          toggle
            .setValue(isEnabled)
            .onChange(async (value) => {
              const plugins = this.plugin.appInternal.plugins;
              if (value) {
                await plugins.enablePluginAndSave(id);
              } else {
                await plugins.disablePluginAndSave(id);
              }
              setting.settingEl.removeClass('plugins-toggle-enabled');
              setting.settingEl.removeClass('plugins-toggle-disabled');
              setting.settingEl.addClass(value ? 'plugins-toggle-enabled' : 'plugins-toggle-disabled');
            }),
        );

      if (isEnabled) {
        setting.settingEl.addClass('plugins-toggle-enabled');
      } else {
        setting.settingEl.addClass('plugins-toggle-disabled');
      }
    }

    if (this.plugin.settings.showSettingsRow) {
      const footer = this.containerEl.createDiv({ cls: 'plugins-toggle-popup-footer' });

      const left = footer.createDiv({ cls: 'plugins-toggle-popup-footer-left' });
      const settingsButton = this.createIconButton(left, 'settings', 'Open plugins toggle settings');
      settingsButton.addEventListener('click', (e) => {
        e.stopPropagation();
        const setting = this.plugin.appInternal.setting;
        setting.open();
        setting.openTabById(this.plugin.manifest.id);
        this.close();
      });
      left.createSpan({ text: 'plugins-toggle', cls: 'plugins-toggle-popup-footer-name' });

      const actions = footer.createDiv({ cls: 'plugins-toggle-popup-footer-actions' });
      const showAllButton = this.createIconButton(
        actions,
        'list',
        this.showAll ? 'Show selected plugins only' : 'Show all plugins',
      );
      showAllButton.setAttribute('data-action', 'show-all');
      if (this.showAll) {
        showAllButton.addClass('is-active');
      }
      showAllButton.addEventListener('click', (e) => {
        e.stopPropagation();
        this.showAll = !this.showAll;
        this.refocusShowAll = true;
        this.render();
      });
    }

    window.setTimeout(() => {
      if (this.refocusShowAll) {
        this.refocusShowAll = false;
        const showAllButton = this.containerEl.querySelector<HTMLElement>('[data-action="show-all"]');
        showAllButton?.focus();
        return;
      }
      const firstToggle = this.containerEl.querySelector('.checkbox-container');
      (firstToggle as HTMLElement)?.focus();
    }, 0);
  }

  private createIconButton(parent: HTMLElement, icon: string, label: string): HTMLElement {
    const button = parent.createEl('button', {
      cls: 'plugins-toggle-gear plugins-toggle-popup-footer-button',
      attr: { 'aria-label': label, type: 'button' },
    });
    setIcon(button, icon);
    return button;
  }

  close() {
    document.removeEventListener('click', this.closeHandler);
    document.removeEventListener('keydown', this.keydownHandler);
    this.containerEl?.remove();
    this.plugin.popup = null;
  }
}
