import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import {
  X,
  Plus,
  Image as ImageIcon,
  Tag,
  AlertCircle,
  Package,
  Camera,
  Upload,
} from 'lucide-react';
import { type DbProduct, type DbCategory, type DbUnit } from '../../db/schema';
import {
  checkDuplicateProductName,
  createCategory,
} from '../../services/productManagementService';
import { uploadProductPhoto } from '../../services/cloudinaryService';
import { NeuSurface, NeuButton, NeuInput } from '../neu';
import { ConfirmDialog } from './ConfirmDialog';

interface ProductFormModalProps {
  isOpen: boolean;
  product?: DbProduct | null; // null for Create, product for Edit
  categories: DbCategory[];
  units: DbUnit[];
  onClose: () => void;
  onSave: (payload: {
    name: string;
    category: number;
    category_name?: string;
    unit: number;
    unit_name?: string;
    current_price: string;
    image?: string | null;
    aliases: string[];
    is_active?: boolean;
  }) => Promise<void>;
  onUnsavedWarning?: () => void;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  product,
  categories,
  units,
  onClose,
  onSave,
}) => {
  const isEditing = Boolean(product?.id);
  const [isUploadingImage, setIsUploadingImage] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [name, setName] = useState<string>('');
  const [categoryId, setCategoryId] = useState<number>(1);
  const [newCategoryName, setNewCategoryName] = useState<string>('');
  const [isAddingNewCat, setIsAddingNewCat] = useState<boolean>(false);
  const [unitId, setUnitId] = useState<number>(1);
  const [price, setPrice] = useState<string>('');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [aliases, setAliases] = useState<string[]>([]);
  const [aliasInput, setAliasInput] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);

  // Validation & Status
  const [error, setError] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState<boolean>(false);

  // Initialize or reset form values
  useEffect(() => {
    if (isOpen) {
      if (product) {
        setName(product.name || '');
        setCategoryId(product.category || (categories[0]?.id ?? 1));
        setUnitId(product.unit || (units[0]?.id ?? 1));
        setPrice(product.current_price || '');
        setImagePreview(product.image || null);
        setAliases(product.aliases?.map((a) => a.alias) || []);
        setIsActive(product.is_active ?? true);
      } else {
        setName('');
        setCategoryId(categories[0]?.id ?? 1);
        setUnitId(units[0]?.id ?? 1);
        setPrice('');
        setImagePreview(null);
        setAliases([]);
        setIsActive(true);
      }
      setIsAddingNewCat(false);
      setNewCategoryName('');
      setAliasInput('');
      setError(null);
      setDuplicateWarning(null);
      setIsDirty(false);
    }
  }, [isOpen, product, categories, units]);

  // Check duplicate product name on name or category change
  useEffect(() => {
    if (name.trim().length >= 3 && categoryId) {
      checkDuplicateProductName(name, categoryId, product?.id).then((found) => {
        if (found) {
          setDuplicateWarning(
            `A similar product "${found.name}" (₹${found.current_price}) already exists in this category.`
          );
        } else {
          setDuplicateWarning(null);
        }
      });
    } else {
      setDuplicateWarning(null);
    }
  }, [name, categoryId, product?.id]);

  if (!isOpen) return null;

  const handleAddAlias = () => {
    const clean = aliasInput.trim();
    if (!clean) return;
    if (aliases.some((a) => a.toLowerCase() === clean.toLowerCase())) {
      setError(`Alias "${clean}" already added.`);
      return;
    }
    setAliases([...aliases, clean]);
    setAliasInput('');
    setError(null);
    setIsDirty(true);
  };

  const handleRemoveAlias = (index: number) => {
    setAliases(aliases.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPEG, WebP).');
      return;
    }

    setIsUploadingImage(true);
    setError(null);
    try {
      const res = await uploadProductPhoto(file);
      setImagePreview(res.url);
      setIsDirty(true);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload image.');
    } finally {
      setIsUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = () => {
    setImagePreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setIsDirty(true);
  };

  const handleSafeClose = () => {
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Product name is required.');
      return;
    }

    const priceNum = parseFloat(price);
    if (isNaN(priceNum) || priceNum <= 0) {
      setError('Please enter a valid positive price.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      let finalCategoryId = categoryId;
      let finalCategoryName = categories.find((c) => c.id === categoryId)?.name;

      if (isAddingNewCat && newCategoryName.trim()) {
        const createdCat = await createCategory(newCategoryName.trim());
        finalCategoryId = createdCat.id;
        finalCategoryName = createdCat.name;
      }

      const selectedUnit = units.find((u) => u.id === unitId);

      await onSave({
        name: cleanName,
        category: finalCategoryId,
        category_name: finalCategoryName,
        unit: unitId,
        unit_name: selectedUnit?.name || 'Unit',
        current_price: priceNum % 1 === 0 ? priceNum.toString() : priceNum.toFixed(2),
        image: imagePreview,
        aliases,
        is_active: isActive,
      });

      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save product.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return ReactDOM.createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px] animate-fade-in"
      onClick={handleSafeClose}
    >
      <div
        className="w-full max-w-md my-auto animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        <NeuSurface
          variant="raised-lg"
          radius="lg"
          className="p-5 flex flex-col gap-3.5 relative border border-white/40 dark:border-black/40 max-h-[85vh] overflow-y-auto no-scrollbar"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-black/5 dark:border-white/5 pb-2.5">
            <div className="flex items-center gap-2">
              <Package size={18} className="text-[var(--accent-primary)]" />
              <h3 className="text-sm font-extrabold text-[var(--text-hero)]">
                {isEditing ? 'Edit Product' : 'Add New Product'}
              </h3>
            </div>

            <button
              type="button"
              onClick={handleSafeClose}
              className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X size={16} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            {/* 1. Product Name */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                Product Name *
              </label>
              <NeuInput
                radius="sm"
                placeholder="e.g. Gold Flake Classic, Vimal ₹5"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setIsDirty(true);
                }}
                required
                autoFocus
                className="py-2 px-3 text-xs font-bold text-[var(--text-hero)]"
              />
              {duplicateWarning && (
                <div className="flex items-start gap-1 mt-1 text-[10px] text-[var(--accent-warning)] font-semibold leading-tight">
                  <AlertCircle size={12} className="shrink-0 mt-0.5" />
                  <span>{duplicateWarning}</span>
                </div>
              )}
            </div>

            {/* 2. Category Selector */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Category *
                </label>
                <button
                  type="button"
                  onClick={() => setIsAddingNewCat((v) => !v)}
                  className="text-[10px] font-bold text-[var(--accent-primary)] hover:underline"
                >
                  {isAddingNewCat ? 'Choose existing' : '+ Add new category'}
                </button>
              </div>

              {isAddingNewCat ? (
                <NeuInput
                  radius="sm"
                  placeholder="Enter new category name..."
                  value={newCategoryName}
                  onChange={(e) => {
                    setNewCategoryName(e.target.value);
                    setIsDirty(true);
                  }}
                  className="py-2 px-3 text-xs"
                />
              ) : (
                <div
                  className="px-3 py-2 rounded-[var(--radius-sm)] flex items-center"
                  style={{
                    backgroundColor: 'var(--surface-base)',
                    boxShadow: 'var(--shadow-pressed)',
                  }}
                >
                  <select
                    value={categoryId}
                    onChange={(e) => {
                      setCategoryId(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full bg-transparent outline-none text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id} className="bg-[var(--surface-base)] text-[var(--text-primary)]">
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 3. Price & Unit Row */}
            <div className="grid grid-cols-2 gap-3">
              {/* Current Price */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                  Current Price (₹) *
                </label>
                <NeuInput
                  radius="sm"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.01"
                  placeholder="0"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value);
                    setIsDirty(true);
                  }}
                  required
                  className="py-2 px-3 text-xs font-black text-[var(--text-hero)]"
                />
              </div>

              {/* Unit Selector */}
              <div>
                <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] block mb-1">
                  Unit *
                </label>
                <div
                  className="px-3 py-2 rounded-[var(--radius-sm)] flex items-center"
                  style={{
                    backgroundColor: 'var(--surface-base)',
                    boxShadow: 'var(--shadow-pressed)',
                  }}
                >
                  <select
                    value={unitId}
                    onChange={(e) => {
                      setUnitId(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full bg-transparent outline-none text-xs font-semibold text-[var(--text-primary)] cursor-pointer"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id} className="bg-[var(--surface-base)] text-[var(--text-primary)]">
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 4. Search Aliases Editor */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1 mb-1">
                <Tag size={11} className="text-[var(--accent-primary)]" />
                <span>Search Aliases</span>
              </label>

              {/* Add alias input row */}
              <div className="flex gap-2 mb-2">
                <NeuInput
                  radius="sm"
                  placeholder="e.g. gf, gold, vim..."
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddAlias();
                    }
                  }}
                  className="py-1.5 px-2.5 text-xs flex-1"
                />
                <NeuButton
                  type="button"
                  variant="neutral"
                  radius="sm"
                  className="px-3 py-1.5 text-xs font-bold shrink-0"
                  onClick={handleAddAlias}
                >
                  <Plus size={13} />
                </NeuButton>
              </div>

              {/* Alias pill list */}
              <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                {aliases.length === 0 ? (
                  <span className="text-[10px] text-[var(--text-secondary)] italic">
                    No aliases added. Users can still search by product name.
                  </span>
                ) : (
                  aliases.map((alias, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--surface-base)] text-[var(--text-primary)] shadow-[var(--shadow-subtle)]"
                    >
                      <span>{alias}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAlias(idx)}
                        className="text-[var(--text-secondary)] hover:text-[var(--accent-danger)]"
                      >
                        <X size={10} />
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* 5. Product Image */}
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1 mb-1">
                <ImageIcon size={11} className="text-[var(--accent-primary)]" />
                <span>Product Image (Optional)</span>
              </label>

              <div className="flex items-center gap-3">
                {imagePreview ? (
                  <div className="relative w-14 h-14 rounded-[var(--radius-sm)] overflow-hidden shadow-[var(--shadow-pressed)] bg-white p-1">
                    <img
                      src={imagePreview}
                      alt="Preview"
                      className="w-full h-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={handleRemoveImage}
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-500 text-white flex items-center justify-center text-[9px]"
                      title="Remove image"
                    >
                      <X size={10} />
                    </button>
                  </div>
                ) : (
                  <div
                    className="w-14 h-14 rounded-[var(--radius-sm)] flex items-center justify-center text-[var(--text-secondary)]"
                    style={{
                      backgroundColor: 'var(--surface-base)',
                      boxShadow: 'var(--shadow-pressed)',
                    }}
                  >
                    <ImageIcon size={20} />
                  </div>
                )}

                <div className="flex-1">
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleImageFile}
                    className="hidden"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageFile}
                    className="hidden"
                    id="manage-product-image-input"
                  />
                  <div className="flex items-center gap-2">
                    <NeuButton
                      type="button"
                      variant="neutral"
                      radius="sm"
                      className="px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1"
                      onClick={() => cameraInputRef.current?.click()}
                      disabled={isUploadingImage}
                    >
                      <Camera size={13} />
                      <span>{isUploadingImage ? 'Uploading...' : 'Camera'}</span>
                    </NeuButton>
                    <NeuButton
                      type="button"
                      variant="neutral"
                      radius="sm"
                      className="px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isUploadingImage}
                    >
                      <Upload size={13} />
                      <span>{imagePreview ? 'Change' : 'Upload'}</span>
                    </NeuButton>
                  </div>
                  <p className="text-[9px] text-[var(--text-secondary)] mt-1">
                    Auto-compressed to ~30KB & synced to all devices.
                  </p>
                </div>
              </div>
            </div>

            {/* 6. Active Toggle (Edit mode) */}
            {isEditing && (
              <div className="flex items-center justify-between pt-1 border-t border-black/5 dark:border-white/5">
                <div>
                  <span className="text-xs font-bold text-[var(--text-primary)] block">
                    Product Status
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">
                    {isActive
                      ? 'Visible in customer catalogue'
                      : 'Hidden from customer catalogue'}
                  </span>
                </div>

                <NeuButton
                  type="button"
                  variant="neutral"
                  radius="sm"
                  className={`px-3 py-1 text-xs font-bold ${
                    isActive
                      ? 'text-[var(--accent-success)]'
                      : 'text-[var(--accent-danger)]'
                  }`}
                  onClick={() => {
                    setIsActive((v) => !v);
                    setIsDirty(true);
                  }}
                >
                  {isActive ? 'Active' : 'Inactive'}
                </NeuButton>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <p className="text-xs font-semibold text-[var(--accent-danger)] animate-fade-in">
                {error}
              </p>
            )}

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-black/5 dark:border-white/5">
              <NeuButton
                type="button"
                variant="neutral"
                radius="md"
                className="px-4 py-2 text-xs font-semibold"
                onClick={handleSafeClose}
                disabled={isSubmitting}
              >
                Cancel
              </NeuButton>

              <NeuButton
                type="submit"
                variant="primary"
                radius="md"
                className="px-5 py-2 text-xs font-bold"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? 'Saving...'
                  : isEditing
                  ? 'Save Changes'
                  : '+ Create Product'}
              </NeuButton>
            </div>
          </form>
        </NeuSurface>
      </div>

      {/* Discard Unsaved Changes Custom Confirmation Modal */}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        title="Discard Unsaved Changes?"
        message="You have unsaved edits in this product form. Are you sure you want to discard them and close?"
        confirmLabel="Discard & Close"
        variant="danger"
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
        onCancel={() => setShowDiscardConfirm(false)}
      />
    </div>,
    document.body
  );
};
