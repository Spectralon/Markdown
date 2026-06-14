import { withAndroidManifest } from 'expo/config-plugins';

/**
 * Expo config plugin that adds intent filters for .md, .markdown and .txt files.
 * This makes the app appear in the "Open with..." dialog when a user taps a markdown or text file,
 * as well as in the share sheet when another app tries to share such a file.
 * Also handles compound extensions like readme.md.txt or notes.markdown.txt.
 */
// Помощник для генерации шаблонов путей
const buildFileMatchData = (extension: string, scheme?: string) => {
  const dataEntries: any[] = [];
  const mimeTypes = ['*/*', 'text/plain'];

  mimeTypes.forEach((mimeType) => {
    const baseAttrs: any = { 'android:mimeType': mimeType };
    
    if (scheme) {
      baseAttrs['android:scheme'] = scheme;
      baseAttrs['android:host'] = '*';
    }

    // 1. Для Android 12+ (API 31): Идеальное решение через pathSuffix
    dataEntries.push({
      $: { ...baseAttrs, 'android:pathSuffix': `.${extension}` }
    });

    // 2. Для старых версий Android: хак для обхода бага с несколькими точками
    // Генерируем паттерны: .*\\.md, .*\\..*\\.md, .*\\..*\\..*\\.md и т.д.
    const base = '.*';
    const dot = '\\\\.'; // В JS это превратится в \\., что в XML станет правильным экранированием

    for (let i = 0; i <= 5; i++) {
      const pathPattern = base + (dot + base).repeat(i) + dot + extension;
      dataEntries.push({
        $: { ...baseAttrs, 'android:pathPattern': pathPattern }
      });
    }
  });

  return dataEntries;
};

const withMarkdownIntent = (config: any) => {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    const applicationArr = manifest.manifest.application || [];
    const application = Array.isArray(applicationArr) ? applicationArr[0] : applicationArr;

    if (!application) {
      return config;
    }

    const activityArr = application.activity || [];
    let activity = activityArr.find(
      (a: any) => a?.$?.['android:name'] === '.MainActivity'
    );

    if (!activity) {
      activity = {
        $: {
          'android:name': '.MainActivity',
          'android:label': config.modRequest.projectName ?? config.slug,
          'android:theme': '@style/AppTheme',
          'android:exported': true as any,
        },
        'intent-filter': [],
      };
      application.activity = [...activityArr, activity];
    }

    const existingFilters = activity['intent-filter'] || [];

    // Очистка предыдущих фильтров (обновлено для поддержки проверки pathSuffix)
    const filteredFilters = existingFilters.filter((f: any) => {
      const actions = f.action;
      const hasViewAction = actions?.some((a: any) => a?.$?.['android:name'] === 'android.intent.action.VIEW');
      const hasSendAction = actions?.some((a: any) => a?.$?.['android:name'] === 'android.intent.action.SEND');
      
      if (hasViewAction || hasSendAction) {
        const dataEntries = f.data;
        const isMarkdownRelated = dataEntries?.some((d: any) => {
          const mimeType = d?.$?.['android:mimeType'];
          const pathPattern = d?.$?.['android:pathPattern'] || '';
          const pathSuffix = d?.$?.['android:pathSuffix'] || '';
          
          return (
            mimeType === 'text/markdown' ||
            mimeType === 'text/x-markdown' ||
            // Расширенная проверка на удаление, чтобы плагин был идемпотентным
            pathPattern.includes('.md') || pathPattern.includes('.markdown') || pathPattern.includes('.txt') ||
            pathSuffix.includes('.md') || pathSuffix.includes('.markdown') || pathSuffix.includes('.txt')
          );
        });
        return !isMarkdownRelated;
      }
      return true;
    });

    // Intent filter для ACTION_VIEW (открытие из файловых менеджеров)
    const viewIntentFilter = {
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'file' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'file' } },
        { $: { 'android:mimeType': 'text/plain', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/plain', 'android:scheme': 'file' } },
        // Массово добавляем сгенерированные правила для всех расширений
        ...buildFileMatchData('md', 'content'),
        ...buildFileMatchData('md', 'file'),
        ...buildFileMatchData('markdown', 'content'),
        ...buildFileMatchData('markdown', 'file'),
        ...buildFileMatchData('txt', 'content'),
        ...buildFileMatchData('txt', 'file'),
      ],
    };

    // Intent filter для ACTION_SEND (меню "Поделиться" из других приложений)
    const sendIntentFilter = {
      action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      data: [
        { $: { 'android:mimeType': 'text/markdown' } },
        { $: { 'android:mimeType': 'text/x-markdown' } },
        ...buildFileMatchData('md'),
        ...buildFileMatchData('markdown'),
        ...buildFileMatchData('txt'),
      ],
    };

    const launcherFilterIndex = filteredFilters.findIndex((f: any) => {
      const actions = f.action;
      return actions?.some((a: any) => a?.$?.['android:name'] === 'android.intent.action.MAIN');
    });

    if (launcherFilterIndex >= 0) {
      filteredFilters.splice(launcherFilterIndex + 1, 0, viewIntentFilter);
      filteredFilters.splice(launcherFilterIndex + 2, 0, sendIntentFilter);
    } else {
      filteredFilters.push(viewIntentFilter);
      filteredFilters.push(sendIntentFilter);
    }

    activity['intent-filter'] = filteredFilters;

    return config;
  });
};

export default withMarkdownIntent;