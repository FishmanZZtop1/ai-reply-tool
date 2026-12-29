export const fallbackOptions = {
    scenes: [
        '👋 Opening Line',
        '💼 Work Email',
        '💬 Social Chat',
        '🏠 Family',
        '🎧 Customer Service',
        '💕 Dating',
        '🎯 Job Interview',
    ],
    roles: ['👔 Boss / Manager', '🤝 Colleague', '😊 Friend', '👨‍👩‍👧 Family', '❤️ Partner', '💼 Client', '👤 Stranger'],
    styles: ['📋 Professional', '🤗 Friendly', '😂 Humorous', '⚡ Direct', '🌸 Subtle', '🎉 Enthusiastic'],
}


// Keep the server values intact. Decorative emoji and translated annotations do
// not belong in the English labels of controls or the extension's search results.
export function optionLabel(value) {
    return value.replace(/^[^a-zA-Z0-9]+(?=[a-zA-Z0-9])/, '')
        .replace(/\s*[(（][^()（）]*\p{Script=Han}[^()（）]*[)）]/gu, '').trim() || value
}
