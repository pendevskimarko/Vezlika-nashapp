import { getLangMeta, getTranslations } from '../i18n.js';

function formatSkopjeDateTime(isoStr, lang = 'mk') {
  try {
    const { dateLocale } = getLangMeta(lang);
    return new Intl.DateTimeFormat(dateLocale, {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

export default function FiskalnaSlip({
  lang = 'mk',
  preview,
  createdReservation,
  featuredPlace,
  loadingPlaces = false,
  saving = false,
  onConfirmSave,
  onCancelPreview,
  onDismissCreated,
  onBookFeatured,
  onResetFilters
}) {
  const t = getTranslations(lang);

  if (preview) {
    return (
      <aside className="sredi-fiskalna rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-2 border-b border-[#B69A70]/60 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746D63]">
                {t.aiReserveSlipTitle}
              </p>
              <h3 className="text-lg font-bold text-[#1A1A1A] mt-0.5 leading-snug">
                {preview.place_name}
              </h3>
            </div>
            <span className="rounded-full bg-[#4A5F4E] px-2.5 py-0.5 text-[11px] font-semibold text-[#F6F1E7] shrink-0">
              {t.statusPending}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm font-mono">
            <div className="col-span-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.dateTime}
              </dt>
              <dd className="font-semibold text-[#1A1A1A] mt-0.5">
                {formatSkopjeDateTime(preview.date_time, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.guestsCount}
              </dt>
              <dd className="font-semibold text-[#1A1A1A] sredi-mkd mt-0.5">
                {preview.people} {t.guestsUnit}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.guestNameShort}
              </dt>
              <dd className="font-semibold text-[#1A1A1A] mt-0.5 truncate">
                {preview.name}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.phoneShort}
              </dt>
              <dd className="font-semibold text-[#1A1A1A] mt-0.5">{preview.phone}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-col gap-2 pt-3 border-t border-[#B69A70]/60">
          <button
            type="button"
            onClick={onConfirmSave}
            disabled={saving}
            className="sredi-btn-primary w-full rounded-xl px-4 py-2.5 disabled:opacity-60"
          >
            {saving ? t.aiReserveSaving : t.aiReserveConfirmBtn}
          </button>
          <button
            type="button"
            onClick={onCancelPreview}
            disabled={saving}
            className="w-full rounded-xl border border-[#514A40]/35 bg-white/60 px-4 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-white/90 transition"
          >
            {t.cancel}
          </button>
        </div>
      </aside>
    );
  }

  if (createdReservation) {
    return (
      <aside className="sredi-fiskalna rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2 border-b border-[#B69A70]/60 pb-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746D63]">
                {t.folioEyebrow}
              </p>
              <h3 className="text-lg font-bold text-[#1A1A1A] mt-0.5">
                {t.aiReserveReceived}
              </h3>
            </div>
            <span className="rounded-full bg-[#4A5F4E] px-2.5 py-0.5 text-[11px] font-semibold text-[#F6F1E7] shrink-0">
              {t.statusPending}
            </span>
          </div>

          <dl className="space-y-2 text-sm font-mono">
            <div>
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.draftPlace}
              </dt>
              <dd className="font-bold text-[#1A1A1A]">
                {createdReservation.places?.name || '—'}
              </dd>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                  {t.dateTime}
                </dt>
                <dd className="font-semibold text-[#1A1A1A]">
                  {formatSkopjeDateTime(createdReservation.date_time, lang)}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                  {t.guestsCount}
                </dt>
                <dd className="font-semibold text-[#1A1A1A] sredi-mkd">
                  {createdReservation.people} {t.guestsUnit}
                </dd>
              </div>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-[0.12em] text-[#746D63]">
                {t.guestNameShort} · {t.phoneShort}
              </dt>
              <dd className="font-semibold text-[#1A1A1A]">
                {createdReservation.name} · {createdReservation.phone}
              </dd>
            </div>
          </dl>
        </div>

        <button
          type="button"
          onClick={onDismissCreated}
          className="w-full rounded-xl border border-[#514A40]/35 bg-white/60 px-4 py-2 text-xs font-semibold text-[#1A1A1A] hover:bg-white/90 transition"
        >
          {t.close}
        </button>
      </aside>
    );
  }

  return (
    <aside className="sredi-fiskalna rounded-2xl p-5 flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 border-b border-[#B69A70]/60 pb-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#746D63]">
              {t.folioEyebrow}
            </p>
            <h3 className="text-base font-bold text-[#1A1A1A] mt-0.5">
              {t.folioStandbyTitle}
            </h3>
          </div>
          <span className="rounded-md border border-[#B69A70] px-2 py-0.5 font-mono text-[10px] font-bold tracking-widest text-[#746D63]">
            MKD
          </span>
        </div>

        <p className="text-xs leading-relaxed text-[#514A40]">
          {t.folioStandbySub}
        </p>

        {featuredPlace ? (
          <div className="rounded-xl border border-[#B69A70]/60 bg-[#FFFCF6]/65 p-3 space-y-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8B5E3C]">
              {t.folioFeaturedLabel}
            </span>
            <div className="flex items-start justify-between gap-2">
              <span className="font-bold text-sm text-[#1A1A1A]">
                {featuredPlace.name}
              </span>
              <span className="font-mono text-xs font-bold text-[#8B5E3C] shrink-0">
                {featuredPlace.price_level}
              </span>
            </div>
            <p className="text-[11px] text-[#514A40]">{featuredPlace.cuisine}</p>
            <div className="flex items-center justify-between pt-1 text-xs font-mono text-[#1A1A1A]">
              <span className="sredi-mkd">
                {featuredPlace.avg_price} {t.currency} / {t.perGuest}
              </span>
              <span className="text-[#746D63]">
                {t.capacity} {featuredPlace.capacity}
              </span>
            </div>
          </div>
        ) : loadingPlaces ? (
          <div className="rounded-xl border border-[#B69A70]/40 bg-[#FFFCF6]/40 p-3 text-xs text-[#746D63]">
            {t.folioEmptyVenue}
          </div>
        ) : (
          <div className="rounded-xl border border-[#B69A70]/55 bg-[#FFFCF6]/55 p-3 space-y-2.5 text-xs text-[#514A40]">
            <p>{t.folioNoMatch}</p>
            {onResetFilters && (
              <button
                type="button"
                onClick={onResetFilters}
                className="w-full rounded-lg border border-[#514A40]/40 bg-white/75 px-3 py-1.5 text-xs font-semibold text-[#1A1A1A] hover:bg-white transition"
              >
                {t.filtersClear}
              </button>
            )}
          </div>
        )}
      </div>

      {featuredPlace && (
        <button
          type="button"
          onClick={() => onBookFeatured?.(featuredPlace)}
          className="sredi-btn-primary w-full rounded-xl px-4 py-2.5"
        >
          {t.folioBookNow}
        </button>
      )}
    </aside>
  );
}
