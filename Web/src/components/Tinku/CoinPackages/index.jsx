// File: src/components/CoinPackages/index.jsx
'use client';

import { useState, useMemo, useCallback } from 'react';

import useCoinPackages from '@/hooks/useCoinPackages';
import { uploadImages } from '@/services/storageService';
import mediaService from '@/services/mediaService';

import Form from '@/components/Tinku/CoinPackages/Form';
import Table from '@/components/Tinku/CoinPackages/Table';

const UI = {
    primary: '#0077B6',
    primaryHover: '#005f92',
    danger: '#E11D48',
    border: '#E2E8F0',
};

export default function CoinPackages() {
    const {
        coinPackages,
        loadingList,
        isSubmitting,
        formData,
        handleChange,
        handleSubmit,
        handleEdit,
        handleDelete,
        handleToggleActive,
        editIndex,
        rowUpdatingId,
        errorMsg,
        message,
        showMessage,
        setShowMessage,
        loadPackages,
        resetForm,
    } = useCoinPackages();

    const [uploading, setUploading] = useState(false);
    const [preview, setPreview] = useState('');
    const [modalImage, setModalImage] = useState(null);
    const [selectedFile, setSelectedFile] = useState(null);
    const [removeExistingImage, setRemoveExistingImage] = useState(false);

    const editingPackage =
        editIndex !== null ? coinPackages[editIndex] : null;
    const protectedPackage =
        String(editingPackage?.name || '').trim().toLowerCase() === 'partner_upgrade';

    const sorted = useMemo(() => {
        return (coinPackages || [])
            .slice()
            .sort((a, b) => Number(b.id) - Number(a.id));
    }, [coinPackages]);

    const indexById = useCallback(
        (id) => {
            return coinPackages.findIndex(
                (x) => Number(x.id) === Number(id)
            );
        },
        [coinPackages]
    );

    const onEditById = useCallback(
        (id) => {
            const idx = indexById(id);
            if (idx < 0) return;

            handleEdit(idx);
            setSelectedFile(null);
            setRemoveExistingImage(false);

            const row = coinPackages[idx];

            const image =
                row?.image_url ||
                row?.media?.[0]?.url ||
                row?.media?.[0]?.image_url ||
                row?.media?.[0]?.media_url ||
                row?.media?.[0]?.path ||
                '';

            setPreview(image);

            if (typeof window !== 'undefined') {
                window.scrollTo({
                    top: 0,
                    behavior: 'smooth',
                });
            }
        },
        [indexById, handleEdit, coinPackages]
    );

    const onSoftDeleteById = useCallback(
        (id) => {
            const idx = indexById(id);
            if (idx >= 0) handleDelete(idx);
        },
        [indexById, handleDelete]
    );

    const onToggleActiveById = useCallback(
        (id) => {
            const idx = indexById(id);
            if (idx >= 0) handleToggleActive(idx);
        },
        [indexById, handleToggleActive]
    );

    const onFileChange = useCallback((e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
        if (!allowedTypes.includes(file.type)) {
            alert('Formato no permitido. Usa JPG, PNG, WEBP o GIF.');
            e.target.value = '';
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            alert('La imagen no debe superar los 5 MB.');
            e.target.value = '';
            return;
        }

        setSelectedFile(file);
        setRemoveExistingImage(false);
        setPreview(URL.createObjectURL(file));
    }, []);

    const onClearImage = useCallback(() => {
        setPreview('');
        setSelectedFile(null);
        setRemoveExistingImage(true);
    }, []);

    const handleAfterSubmit = useCallback(
        async (savedPackage) => {
            try {
                const previousMedia = editIndex !== null
                    ? (coinPackages[editIndex]?.media || [])
                    : [];

                if (editIndex !== null && selectedFile && savedPackage?.id) {
                    setUploading(true);

                    const urls = await uploadImages([selectedFile], {
                        entityType: 'coin_package',
                        entityId: savedPackage.id,
                        folder: 'coin-packages',
                    });

                    if (urls?.[0]) {
                        await Promise.all(
                            previousMedia
                                .filter((item) => item?.id)
                                .map((item) => mediaService.remove(item.id))
                        );
                    }
                } else if (
                    editIndex !== null &&
                    removeExistingImage &&
                    savedPackage?.id
                ) {
                    await Promise.all(
                        previousMedia
                            .filter((item) => item?.id)
                            .map((item) => mediaService.remove(item.id))
                    );
                }

                await loadPackages();
                resetForm();

                setPreview('');
                setSelectedFile(null);
                setRemoveExistingImage(false);
            } catch (err) {
                console.error(err);
                alert(err?.message || 'El paquete se guardó, pero no se pudo actualizar su imagen.');
            } finally {
                setUploading(false);
            }
        },
        [selectedFile, removeExistingImage, editIndex, coinPackages, loadPackages, resetForm]
    );

    const handleCancel = useCallback(() => {
        resetForm();
        setPreview('');
        setSelectedFile(null);
        setRemoveExistingImage(false);
    }, [resetForm]);

    return (
        <div className="space-y-6">
            {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {errorMsg}
                </div>
            )}

            {showMessage && message && (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                    <span>{message}</span>
                    <button type="button" onClick={() => setShowMessage(false)} className="font-bold" aria-label="Cerrar mensaje">×</button>
                </div>
            )}

            {protectedPackage && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
                    <strong>Paquete protegido:</strong> puedes actualizar los Tinkus, el precio y la imagen de partner_upgrade, pero no renombrarlo, desactivarlo ni archivarlo.
                </div>
            )}
            <Form
                UI={UI}
                formData={formData}
                isSubmitting={isSubmitting}
                uploading={uploading}
                editIndex={editIndex}
                handleChange={handleChange}
                handleSubmit={(e) => handleSubmit(e, handleAfterSubmit, selectedFile ? [selectedFile] : [])}
                preview={preview}
                onFileChange={onFileChange}
                onClearImage={onClearImage}
                onCancel={handleCancel}
                protectedPackage={protectedPackage}
            />

            <Table
                UI={UI}
                rows={sorted}
                loading={loadingList}
                onRefresh={loadPackages}
                onEditById={onEditById}
                onSoftDeleteById={onSoftDeleteById}
                onToggleActiveById={onToggleActiveById}
                onImageClick={(url) => setModalImage(url)}
                rowUpdatingId={rowUpdatingId}
            />

            {modalImage && (
                <div
                    className="fixed inset-0 flex items-center justify-center z-50 backdrop-blur-sm"
                    style={{
                        background:
                            'radial-gradient(circle at 50% 40%, rgba(0,0,0,0.45), rgba(0,0,0,0.65) 60%, rgba(0,0,0,0.75))',
                    }}
                    onClick={() => setModalImage(null)}
                >
                    <div
                        className="relative bg-white/90 p-4 rounded-2xl shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={modalImage}
                            alt="Ampliación"
                            className="max-h-[85vh] max-w-[85vw] rounded-lg shadow-lg border border-slate-200"
                        />

                        <button
                            onClick={() => setModalImage(null)}
                            className="absolute top-3 right-3 bg-black/60 text-white rounded-full px-2 py-1 hover:bg-black/80 transition"
                        >
                            ✕
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
