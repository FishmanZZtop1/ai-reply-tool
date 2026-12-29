import { useState, useCallback, memo } from 'react'
import { fallbackOptions, optionLabel } from '../features/generation/options'
import ConfigPanel from './ConfigPanel'
import ContentPanel from './ContentPanel'

const Generator = memo(function Generator({
    page,
    signedIn,
    onGenerate,
    results,
    isLoading,
    optionCatalog,
    errorMessage,
    historyEntries,
}) {
    const [config, setConfig] = useState({
        scene: (optionCatalog?.scenes ?? fallbackOptions.scenes).find(item => optionLabel(item) === page?.scene) ?? '',
        role: '',
        style: '',
        styleCustom: '',
        length: 'Shorter',
        variations: page?.scene ? String(page.replies.length) : '3',
        emoji: true,
        message: '',
        notes: '',
        sceneCustom: '',
        roleCustom: '',
    })

    const handleConfigChange = useCallback((newConfig) => {
        setConfig(newConfig)
    }, [])

    return (
        <div className="reply-composer grid grid-cols-1 lg:grid-cols-2 rounded-3xl">
            <div className="reply-settings min-w-0 p-6 lg:p-8">
                <ConfigPanel
                    config={config}
                    onConfigChange={handleConfigChange}
                    sceneOptions={optionCatalog?.scenes}
                    roleOptions={optionCatalog?.roles}
                    styleOptions={optionCatalog?.styles}
                />
            </div>
            <div className="reply-content min-w-0 p-6 lg:p-8">
                <ContentPanel
                    signedIn={signedIn}
                    config={config}
                    onConfigChange={handleConfigChange}
                    onGenerate={onGenerate}
                    isLoading={isLoading}
                    results={results}
                    errorMessage={errorMessage}
                    historyEntries={historyEntries}
                />
            </div>
        </div>
    )
})

export default Generator
