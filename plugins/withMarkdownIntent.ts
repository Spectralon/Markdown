import { withAndroidManifest } from 'expo/config-plugins';

/**
 * Генерирует массив data-элементов, жестко привязанных к конкретному расширению.
 * Теперь обязательно включает android:host, без которого маски путей игнорируются.
 */
const buildFileMatchData = (extension: string) => {
  const dataEntries: any[] = [];
  const mimeTypes = ['*/*', 'text/plain'];
  const schemes = ['content', 'file'];

  mimeTypes.forEach((mimeType) => {
    schemes.forEach((scheme) => {
      const baseAttrs = {
        'android:mimeType': mimeType,
        'android:scheme': scheme,
        'android:host': '*', // КРИТИЧЕСКИ ВАЖНО! Без этого Android игнорирует pathPattern и pathSuffix
      };

      // 1. Для Android 12+ (API 31+)
      dataEntries.push({
        $: { ...baseAttrs, 'android:pathSuffix': `.${extension}` }
      });

      // 2. Для старых версий Android (обход бага с несколькими точками в имени)
      const base = '.*';
      const dot = '\\\\.'; // В XML превратится в \\. для экранирования точки
      
      for (let i = 0; i <= 5; i++) {
        const pathPattern = base + (dot + base).repeat(i) + dot + extension;
        dataEntries.push({
          $: { ...baseAttrs, 'android:pathPattern': pathPattern }
        });
      }
    });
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

    // Очистка старых фильтров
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
            pathPattern.includes('.md') || pathPattern.includes('.markdown') || pathPattern.includes('.txt') ||
            pathSuffix.includes('.md') || pathSuffix.includes('.markdown') || pathSuffix.includes('.txt')
          );
        });
        return !isMarkdownRelated;
      }
      return true;
    });

    // Фабрики для создания изолированных блоков
    const createViewIntentFilter = (data: any[]) => ({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data,
    });

    const createSendIntentFilter = (data: any[]) => ({
      action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      data,
    });

    // Формируем чистые, изолированные группы фильтров
    const newFilters = [
      // Группа 1: Строгие MIME-типы (для файлов из современных SAF-проводников через content:// с ID)
      createViewIntentFilter([
        { $: { 'android:mimeType': 'text/markdown' } },
        { $: { 'android:mimeType': 'text/x-markdown' } },
        { $: { 'android:mimeType': 'text/plain' } }, // Позволит открывать файлы, распознанные как обычный текст
      ]),
      createSendIntentFilter([
        { $: { 'android:mimeType': 'text/markdown' } },
        { $: { 'android:mimeType': 'text/x-markdown' } },
        { $: { 'android:mimeType': 'text/plain' } },
      ]),

      // Группа 2: Фильтры по расширениям путей (для file:// и проводников старого типа)
      createViewIntentFilter(buildFileMatchData('md')),
      createSendIntentFilter(buildFileMatchData('md')),

      createViewIntentFilter(buildFileMatchData('markdown')),
      createSendIntentFilter(buildFileMatchData('markdown')),

      createViewIntentFilter(buildFileMatchData('txt')),
      createSendIntentFilter(buildFileMatchData('txt')),
    ];

    const launcherFilterIndex = filteredFilters.findIndex((f: any) => {
      const actions = f.action;
      return actions?.some((a: any) => a?.$?.['android:name'] === 'android.intent.action.MAIN');
    });

    if (launcherFilterIndex >= 0) {
      filteredFilters.splice(launcherFilterIndex + 1, 0, ...newFilters);
    } else {
      filteredFilters.push(...newFilters);
    }

    activity['intent-filter'] = filteredFilters;

    return config;
  });
};

export default withMarkdownIntent;