"use client";

import { ChevronLeft, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { EquipmentCategory } from "@/app/models/equipment/equipment";
import { AdminOnly } from "@/components/AdminOnly";
import { ErrorMessage } from "@/components/ErrorMessage";
import { staggerStyle } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { goBackOrFallback } from "@/lib/backLink";
import { pluralize } from "@/lib/bookingPresentation";
import { equipmentApi } from "@/lib/equipmentApi";
import { equipmentCategoryNames as categoryNames } from "@/lib/equipmentPresentation";
import { getErrorMessage } from "@/lib/userFacingMessages";
import { randomId } from "@/lib/utils";

type EquipmentAttribute = { id: string; key: string; value: string };

export default function CreateEquipmentPage() {
  return (
    <AdminOnly>
      <CreateEquipmentForm />
    </AdminOnly>
  );
}

function CreateEquipmentForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<string>("");
  const [osnova, setOsnova] = useState(false);
  const [itemCountInput, setItemCountInput] = useState("1");
  const [attributes, setAttributes] = useState<EquipmentAttribute[]>([]);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const submittingRef = useRef(false);

  const trimmedCount = itemCountInput.trim();
  const parsedItemCount = /^\d+$/.test(trimmedCount)
    ? Number.parseInt(trimmedCount, 10)
    : Number.NaN;

  const clearError = (field: string) => {
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const validateForm = (): Record<string, string> => {
    const newErrors: Record<string, string> = {};

    if (!name || name.trim() === "") {
      newErrors.name = "Название не может быть пустым";
    } else if (name.trim().length < 2) {
      newErrors.name = "Название должно содержать не менее 2 символов";
    }

    if (description.trim() !== "" && description.trim().length < 5) {
      newErrors.description = "Описание должно содержать не менее 5 символов";
    }

    if (!category) {
      newErrors.category = "Выберите категорию оборудования";
    }

    if (!Number.isInteger(parsedItemCount) || parsedItemCount < 1) {
      newErrors.itemCount = "Необходимо создать хотя бы 1 экземпляр";
    } else if (parsedItemCount > 100) {
      newErrors.itemCount = "Максимум 100 экземпляров за раз";
    }

    attributes.forEach((attr, index) => {
      if (!attr.key.trim()) {
        newErrors[`attr_key_${index}`] =
          "Название атрибута не может быть пустым";
      }
      if (!attr.value.trim()) {
        newErrors[`attr_value_${index}`] =
          "Значение атрибута не может быть пустым";
      }

      const normalizedKey = attr.key.trim().toLocaleLowerCase("ru-RU");
      if (
        normalizedKey &&
        attributes.some(
          (other, otherIndex) =>
            otherIndex !== index &&
            other.key.trim().toLocaleLowerCase("ru-RU") === normalizedKey,
        )
      ) {
        newErrors[`attr_key_${index}`] =
          "Названия атрибутов не должны повторяться";
      }
    });

    return newErrors;
  };

  const addAttribute = () => {
    setAttributes((current) => [
      ...current,
      { id: randomId(), key: "", value: "" },
    ]);
  };

  const removeAttribute = (index: number) => {
    setAttributes((current) => current.filter((_, i) => i !== index));
    setErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([field]) => !field.startsWith("attr_")),
      ),
    );
  };

  const updateAttribute = (
    index: number,
    field: "key" | "value",
    value: string,
  ) => {
    setAttributes((current) =>
      current.map((attribute, attributeIndex) =>
        attributeIndex === index ? { ...attribute, [field]: value } : attribute,
      ),
    );
    clearError(`attr_${field}_${index}`);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    const validationErrors = validateForm();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});

    try {
      submittingRef.current = true;
      setLoading(true);

      const attributesObject: Record<string, string> = {};
      attributes.forEach((attr) => {
        if (attr.key.trim() && attr.value.trim()) {
          attributesObject[attr.key.trim()] = attr.value.trim();
        }
      });

      const equipmentData = {
        name: name.trim(),
        description: description.trim() || undefined,
        category: Number.parseInt(category, 10) as EquipmentCategory,
        osnova,
        attributes:
          Object.keys(attributesObject).length > 0
            ? attributesObject
            : undefined,
        initialItemCount: parsedItemCount,
      };

      const result = await equipmentApi.create_model(equipmentData);

      router.push(`/equipment/${result.id}`);
    } catch (error: unknown) {
      console.error("Ошибка создания оборудования:", error);
      setErrors({
        form: getErrorMessage(error, "Не удалось создать оборудование"),
      });
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="bg-background px-4 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pb-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            onClick={() => goBackOrFallback(router, "/dashboard")}
            size="icon"
            aria-label="Назад"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="design-headline-reveal text-2xl lg:text-3xl font-bold">
              Создание оборудования
            </h1>
            <p className="text-sm text-muted-foreground">
              Добавьте новую модель оборудования в каталог
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="design-stagger-item bg-card border border-border rounded-xl p-6 space-y-6"
        >
          {errors.form && <ErrorMessage message={errors.form} />}

          <div className="space-y-2">
            <Label htmlFor="name">
              Название <span className="text-destructive">*</span>
            </Label>
            <Input
              id="name"
              placeholder="Например: Canon EOS R5"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearError("name");
              }}
              className={errors.name ? "border-destructive" : ""}
              disabled={loading}
            />
            {errors.name && (
              <p className="text-sm text-destructive">{errors.name}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">Описание (необязательно)</Label>
            <Textarea
              id="description"
              placeholder="Подробное описание оборудования"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clearError("description");
              }}
              rows={4}
              className={errors.description ? "border-destructive" : ""}
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">
              Если заполнено — не менее 5 символов.
            </p>
            {errors.description && (
              <p className="text-sm text-destructive">{errors.description}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">
              Категория <span className="text-destructive">*</span>
            </Label>
            <Select
              value={category}
              onValueChange={(value) => {
                setCategory(value);
                clearError("category");
              }}
              disabled={loading}
            >
              <SelectTrigger
                id="category"
                className={errors.category ? "border-destructive" : ""}
              >
                <SelectValue placeholder="Выберите категорию" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(categoryNames).map(([key, value]) => (
                  <SelectItem key={key} value={key}>
                    {value}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category && (
              <p className="text-sm text-destructive">{errors.category}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="itemCount">
              Количество экземпляров <span className="text-destructive">*</span>
            </Label>
            <Input
              id="itemCount"
              type="number"
              inputMode="numeric"
              min="1"
              max="100"
              placeholder="Введите количество"
              value={itemCountInput}
              onChange={(e) => {
                setItemCountInput(e.target.value);
                clearError("itemCount");
              }}
              className={errors.itemCount ? "border-destructive" : ""}
              disabled={loading}
            />
            {errors.itemCount && (
              <p className="text-sm text-destructive">{errors.itemCount}</p>
            )}
            <p className="text-xs text-muted-foreground">
              {Number.isInteger(parsedItemCount) &&
              parsedItemCount >= 1 &&
              parsedItemCount <= 100
                ? `Будет создано ${pluralize(parsedItemCount, {
                    one: "экземпляр",
                    few: "экземпляра",
                    many: "экземпляров",
                  })} с уникальными инвентарными номерами`
                : "Укажите число от 1 до 100"}
            </p>
          </div>

          {/* Osnova чекбокс */}
          <div className="flex items-center space-x-2">
            <Checkbox
              id="osnova"
              checked={osnova}
              onCheckedChange={(checked) => setOsnova(checked === true)}
              disabled={loading}
            />
            <Label
              htmlFor="osnova"
              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
            >
              Доступно только основе
            </Label>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Label>Атрибуты (необязательно)</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addAttribute}
                disabled={loading}
              >
                <Plus className="w-4 h-4 mr-2" />
                Добавить атрибут
              </Button>
            </div>

            {attributes.length > 0 && (
              <div className="space-y-3">
                {attributes.map((attr, index) => (
                  <div
                    key={attr.id}
                    style={staggerStyle(index)}
                    className="design-stagger-item grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start"
                  >
                    <div className="flex-1 space-y-2">
                      <Input
                        placeholder="Название (например: Разрешение)"
                        value={attr.key}
                        onChange={(e) =>
                          updateAttribute(index, "key", e.target.value)
                        }
                        className={
                          errors[`attr_key_${index}`]
                            ? "border-destructive"
                            : ""
                        }
                        disabled={loading}
                      />
                      {errors[`attr_key_${index}`] && (
                        <p className="text-sm text-destructive">
                          {errors[`attr_key_${index}`]}
                        </p>
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      <Input
                        placeholder="Значение (например: 45 МП)"
                        value={attr.value}
                        onChange={(e) =>
                          updateAttribute(index, "value", e.target.value)
                        }
                        className={
                          errors[`attr_value_${index}`]
                            ? "border-destructive"
                            : ""
                        }
                        disabled={loading}
                      />
                      {errors[`attr_value_${index}`] && (
                        <p className="text-sm text-destructive">
                          {errors[`attr_value_${index}`]}
                        </p>
                      )}
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => removeAttribute(index)}
                      disabled={loading}
                      className="mt-0"
                      aria-label={`Удалить атрибут ${index + 1}`}
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {attributes.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Добавьте атрибуты для указания характеристик оборудования
                (разрешение, вес, размер матрицы и т.д.)
              </p>
            )}
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="submit"
              className="flex-1"
              size="lg"
              disabled={loading}
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin mr-2" />
                  Создание...
                </>
              ) : (
                "Создать оборудование"
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => goBackOrFallback(router, "/dashboard")}
              disabled={loading}
            >
              Отмена
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
