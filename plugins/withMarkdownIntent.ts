import { withAndroidManifest } from 'expo/config-plugins';

/**
 * Expo config plugin that adds intent filters for .md, .markdown and .txt files.
 */
const buildFileMatchData = (extension: string) => {
  const dataEntries: any[] = [];
  const mimeTypes = ['*/*', 'text/plain'];

  mimeTypes.forEach((mimeType) => {
    // 1. WITHOUT scheme - matches ANY URI (content://, file://, etc.)
    // This is critical for Android's MIME type resolution
    const noSchemeAttrs: any = { 'android:mimeType': mimeType };

    // pathSuffix without scheme
    dataEntries.push({
      $: { ...noSchemeAttrs, 'android:pathSuffix': `.${extension}` }
    });

    // pathPattern variants for compound extensions
    const base = '.*';
    const dot = '\\\\.';

    for (let i = 0; i <= 5; i++) {
      const pathPattern = base + (dot + base).repeat(i) + dot + extension;
      dataEntries.push({
        $: { ...noSchemeAttrs, 'android:pathPattern': pathPattern }
      });
    }

    // 2. WITH scheme='content' - for content:// URIs from file managers
    const contentAttrs: any = { 'android:mimeType': mimeType, 'android:scheme': 'content' };

    dataEntries.push({
      $: { ...contentAttrs, 'android:pathSuffix': `.${extension}` }
    });

    for (let i = 0; i <= 5; i++) {
      const pathPattern = base + (dot + base).repeat(i) + dot + extension;
      dataEntries.push({
        $: { ...contentAttrs, 'android:pathPattern': pathPattern }
      });
    }

    // 3. WITH scheme='file' - for file:// URIs
    const fileAttrs: any = { 'android:mimeType': mimeType, 'android:scheme': 'file' };

    dataEntries.push({
      $: { ...fileAttrs, 'android:pathSuffix': `.${extension}` }
    });

    for (let i = 0; i <= 5; i++) {
      const pathPattern = base + (dot + base).repeat(i) + dot + extension;
      dataEntries.push({
        $: { ...fileAttrs, 'android:pathPattern': pathPattern }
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

    // Remove previous markdown-related filters (idempotent)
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

    // Intent filter for ACTION VIEW (opening from file managers)
    const viewIntentFilter = {
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [
        // Specific markdown MIME types (scheme-agnostic)
        { $: { 'android:mimeType': 'text/markdown' } },
        { $: { 'android:mimeType': 'text/x-markdown' } },
        // text/plain without scheme - matches ANY URI with .txt extension
        ...buildFileMatchData('md'),
        ...buildFileMatchData('markdown'),
        ...buildFileMatchData('txt'),
      ],
    };

    // Intent filter for ACTION SEND (share sheet from other apps)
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
