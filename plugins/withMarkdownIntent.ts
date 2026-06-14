import { withAndroidManifest } from 'expo/config-plugins';

/**
 * Expo config plugin that adds an intent filter for .md and .markdown files.
 * This makes the app appear in the "Open with..." dialog when a user taps a markdown file.
 */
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
      // Create MainActivity entry if it doesn't exist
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

    const intentFilter = {
      action: [
        { $: { 'android:name': 'android.intent.action.VIEW' } },
      ],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [
        // Markdown MIME types with content/file schemes
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'file' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'file' } },
        // Catch-all for path patterns matching .md / .markdown
        { $: { 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.markdown' } },
        { $: { 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.markdown' } },
      ],
    };

    // Avoid duplicate intent filters
    const existingFilters = activity['intent-filter'] || [];
    const hasMarkdownFilter = existingFilters.some((f: any) => {
      const actions = f.action;
      return actions?.some(
        (a: any) => a?.$?.['android:name'] === 'android.intent.action.VIEW'
      );
    });

    if (!hasMarkdownFilter) {
      activity['intent-filter'] = [...existingFilters, intentFilter];
    }

    return config;
  });
};

export default withMarkdownIntent;
