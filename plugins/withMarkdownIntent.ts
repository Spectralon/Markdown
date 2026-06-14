import { withAndroidManifest } from 'expo/config-plugins';

/**
 * Expo config plugin that adds intent filters for .md, .markdown and .txt files.
 * This makes the app appear in the "Open with..." dialog when a user taps a markdown or text file,
 * as well as in the share sheet when another app tries to share such a file.
 * Also handles compound extensions like readme.md.txt or notes.markdown.txt.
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

    const existingFilters = activity['intent-filter'] || [];

    // Remove any existing markdown-related intent filters to avoid duplicates
    const filteredFilters = existingFilters.filter((f: any) => {
      const actions = f.action;
      const hasViewAction = actions?.some(
        (a: any) => a?.$?.['android:name'] === 'android.intent.action.VIEW'
      );
      const hasSendAction = actions?.some(
        (a: any) => a?.$?.['android:name'] === 'android.intent.action.SEND'
      );
      // Keep LAUNCHER and MAIN filters, remove VIEW/SEND filters that we'll replace
      if (hasViewAction || hasSendAction) {
        const dataEntries = f.data;
        const isMarkdownRelated = dataEntries?.some((d: any) => {
          const mimeType = d?.$?.['android:mimeType'];
          const pathPattern = d?.$?.['android:pathPattern'];
          return (
            mimeType === 'text/markdown' ||
            mimeType === 'text/x-markdown' ||
            mimeType === 'text/plain' ||
            (mimeType === '*/*' && (pathPattern?.includes('.md') || pathPattern?.includes('.markdown') || pathPattern?.includes('.txt')))
          );
        });
        // Only remove if it's markdown-related, keep other VIEW filters
        return !isMarkdownRelated;
      }
      return true;
    });

    // Intent filter for ACTION_VIEW - opening files directly (file managers)
    const viewIntentFilter = {
      action: [
        { $: { 'android:name': 'android.intent.action.VIEW' } },
      ],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
        { $: { 'android:name': 'android.intent.category.BROWSABLE' } },
      ],
      data: [
        // Markdown-specific MIME types with content/file schemes
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/markdown', 'android:scheme': 'file' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/x-markdown', 'android:scheme': 'file' } },
        // text/plain catch-all - many file managers use this for unknown text files
        { $: { 'android:mimeType': 'text/plain', 'android:scheme': 'content' } },
        { $: { 'android:mimeType': 'text/plain', 'android:scheme': 'file' } },
        // Wildcard MIME type with path patterns - catches any URI pointing to .md/.markdown files
        // Note: No $ anchor for maximum compatibility across Android versions (matches substring)
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.markdown' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.markdown' } },
        // .txt file associations (including compound extensions like readme.md.txt)
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.txt' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.txt' } },
        // Compound extension patterns - files like readme.md.txt, notes.markdown.txt
        // These catch cases where a markdown file has been saved with an additional .txt extension
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.md\\.txt' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.md\\.txt' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'content', 'android:host': '*', 'android:pathPattern': '.*\\.markdown\\.txt' } },
        { $: { 'android:mimeType': '*/*', 'android:scheme': 'file', 'android:host': '*', 'android:pathPattern': '.*\\.markdown\\.txt' } },
      ],
    };

    // Intent filter for ACTION_SEND - receiving shared files from other apps
    const sendIntentFilter = {
      action: [
        { $: { 'android:name': 'android.intent.action.SEND' } },
      ],
      category: [
        { $: { 'android:name': 'android.intent.category.DEFAULT' } },
      ],
      data: [
        // Markdown MIME types for shared content
        { $: { 'android:mimeType': 'text/markdown' } },
        { $: { 'android:mimeType': 'text/x-markdown' } },
        // text/plain with path pattern for shared files (including compound extensions)
        { $: { 'android:mimeType': 'text/plain', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:mimeType': 'text/plain', 'android:pathPattern': '.*\\.markdown' } },
        { $: { 'android:mimeType': 'text/plain', 'android:pathPattern': '.*\\.txt' } },
        // Wildcard with path pattern for any shared file (including compound extensions)
        { $: { 'android:mimeType': '*/*', 'android:pathPattern': '.*\\.md' } },
        { $: { 'android:mimeType': '*/*', 'android:pathPattern': '.*\\.markdown' } },
        { $: { 'android:mimeType': '*/*', 'android:pathPattern': '.*\\.txt' } },
        // Compound extension patterns for share sheet - files like readme.md.txt
        { $: { 'android:mimeType': '*/*', 'android:pathPattern': '.*\\.md\\.txt' } },
        { $: { 'android:mimeType': '*/*', 'android:pathPattern': '.*\\.markdown\\.txt' } },
      ],
    };

    // Insert the new filters after the LAUNCHER filter
    const launcherFilterIndex = filteredFilters.findIndex((f: any) => {
      const actions = f.action;
      return actions?.some(
        (a: any) => a?.$?.['android:name'] === 'android.intent.action.MAIN'
      );
    });

    if (launcherFilterIndex >= 0) {
      // Insert VIEW filter after LAUNCHER
      filteredFilters.splice(launcherFilterIndex + 1, 0, viewIntentFilter);
      // Insert SEND filter after VIEW
      filteredFilters.splice(launcherFilterIndex + 2, 0, sendIntentFilter);
    } else {
      // No LAUNCHER filter found, append at the end
      filteredFilters.push(viewIntentFilter);
      filteredFilters.push(sendIntentFilter);
    }

    activity['intent-filter'] = filteredFilters;

    return config;
  });
};

export default withMarkdownIntent;
