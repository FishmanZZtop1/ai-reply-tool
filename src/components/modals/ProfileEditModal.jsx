import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Avatar, Button, FileButton, TextInput, UnstyledButton } from '@mantine/core'
import { X } from 'lucide-react'
import { useDialogFocus } from './useDialogFocus'
import { modalBackdrop, modalContent, springs } from '../../motion/config'

const ProfileEditModal = memo(function ProfileEditModal({
    isOpen,
    onClose,
    onSave,
    loading,
    errorMessage,
    userId,
    email,
    initialDisplayName,
    initialAvatarUrl,
    defaultAvatarUrl,
}) {
    const dialog = useDialogFocus(isOpen, onClose)
    const resetUpload = useRef(null)
    const [displayName, setDisplayName] = useState('')
    const [avatarUrl, setAvatarUrl] = useState('')
    const [avatarFile, setAvatarFile] = useState(null)
    const [avatarPreviewUrl, setAvatarPreviewUrl] = useState('')

    useEffect(() => {
        if (!isOpen) {
            return
        }
        setDisplayName(initialDisplayName || '')
        setAvatarUrl(initialAvatarUrl || '')
        setAvatarFile(null)
        setAvatarPreviewUrl('')
    }, [initialAvatarUrl, initialDisplayName, isOpen])

    useEffect(() => {
        return () => {
            if (avatarPreviewUrl) {
                URL.revokeObjectURL(avatarPreviewUrl)
            }
        }
    }, [avatarPreviewUrl])

    const previewAvatar = useMemo(() => {
        if (avatarPreviewUrl) {
            return avatarPreviewUrl
        }

        const candidate = avatarUrl.trim()
        if (!candidate) {
            return defaultAvatarUrl
        }
        return candidate
    }, [avatarPreviewUrl, avatarUrl, defaultAvatarUrl])

    const handleAvatarFileChange = (nextFile) => {
        if (!nextFile) {
            return
        }

        if (!nextFile.type.startsWith('image/')) {
            return
        }

        setAvatarFile(nextFile)
        setAvatarPreviewUrl(URL.createObjectURL(nextFile))
    }

    const handleSubmit = async (event) => {
        event.preventDefault()
        await onSave?.({
            displayName: displayName.trim(),
            avatarFile,
            avatarUrl: avatarUrl.trim(),
        })
    }

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4">
                    <motion.div
                        className="absolute inset-0 bg-black/30"
                        style={{ backdropFilter: 'blur(8px)' }}
                        variants={modalBackdrop}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                        onClick={onClose}
                    />

                    <motion.div
                        {...dialog}
                        aria-labelledby="profile-dialog-title"
                        className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl p-4 sm:p-7"
                        style={{
                            background: 'linear-gradient(135deg, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.95) 100%)',
                            boxShadow: '0 25px 80px rgba(0,0,0,0.15)',
                            border: '1px solid rgba(255,255,255,0.6)',
                        }}
                        variants={modalContent}
                        initial="hidden"
                        animate="visible"
                        exit="exit"
                    >
                        <UnstyledButton component={motion.button}
                            onClick={onClose}
                            aria-label="Close edit profile modal"
                            className="absolute top-5 right-5 w-10 h-10 flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-600 hover:bg-gray-100"
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                        >
                            <X size={20} aria-hidden="true" />
                        </UnstyledButton>

                        <motion.div
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.05, type: 'spring', ...springs.smooth }}
                        >
                            <h2 id="profile-dialog-title" className="text-2xl font-bold text-gray-900">Edit Profile</h2>
                            <p className="text-sm text-gray-500 mt-1">Update your public avatar and display ID.</p>
                        </motion.div>

                        <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
                            <div className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50/70 p-3">
                                <Avatar src={previewAvatar} alt="Profile preview" name={displayName || 'User'}
                                    size={56} radius="xl" className="ring-2 ring-white shadow" />
                                <div className="min-w-0">
                                    <div className="text-sm font-semibold text-gray-900 truncate">{displayName || email || 'User'}</div>
                                    <div className="text-xs text-gray-500 truncate">{email || userId || ''}</div>
                                </div>
                            </div>

                            <TextInput label="Display ID" maxLength={60} value={displayName}
                                onChange={event => setDisplayName(event.currentTarget.value)}
                                placeholder="e.g. ian_reply" styles={{ input: { height: 44, paddingInline: 16 } }} />

                            <fieldset className="min-w-0">
                                <legend className="text-sm font-medium text-gray-700">Avatar</legend>
                                <div className="mt-1 rounded-xl border border-gray-200 p-3 bg-white">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <FileButton resetRef={resetUpload} onChange={handleAvatarFileChange}
                                            accept="image/png,image/jpeg,image/webp,image/gif,image/avif">
                                            {props => <Button {...props} size="xs" h={36} radius="sm" color="dark">Upload image</Button>}
                                        </FileButton>
                                        {avatarFile && (
                                            <Button size="xs" h={36} radius="sm" variant="default" onClick={() => {
                                                resetUpload.current?.()
                                                setAvatarFile(null)
                                                setAvatarPreviewUrl('')
                                            }}>Clear</Button>
                                        )}
                                    </div>
                                    <div role="status" className="mt-2 text-xs text-gray-600 break-words">
                                        {avatarFile ? avatarFile.name : 'PNG, JPG, WEBP, GIF or AVIF, up to 5 MB.'}
                                    </div>
                                </div>
                            </fieldset>

                            {errorMessage && (
                                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs px-3 py-2">
                                    {errorMessage}
                                </div>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                <Button variant="default" h={40} onClick={onClose}>Cancel</Button>
                                <Button type="submit" h={40} color="dark" disabled={loading} aria-busy={loading}>
                                    {loading ? 'Saving...' : 'Save Profile'}
                                </Button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    )
})

export default ProfileEditModal
