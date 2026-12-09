import { SchoolProfile } from '../types/bpopp';

interface SchoolLetterheadProps {
  profile: SchoolProfile;
  compact?: boolean;
}

export function SchoolLetterhead({ profile, compact = false }: SchoolLetterheadProps) {
  return (
    <div
      className={`sheet-calibri flex items-center gap-4 border-b-[3px] border-slate-950 ${
        compact ? 'pb-2 mb-4' : 'pb-2.5 mb-5'
      }`}
    >
      <div className="shrink-0 pl-1">
        <img
          src={profile.logoUrl || '/assets/aistudio/smamio_89bf0051.png'}
          alt={`Logo ${profile.namaSekolah}`}
          className="w-16 h-16 object-contain"
          referrerPolicy="no-referrer"
        />
      </div>
      <div className="flex-1 text-center pr-6">
        <h2 className="text-[19px] font-bold tracking-wide text-slate-950 uppercase leading-tight">
          {profile.namaSekolah}
        </h2>
        <p className="text-[12px] italic text-slate-900 mt-0.5">{profile.motto}</p>
        <p className="text-[11px] text-slate-800 mt-0.5 leading-snug">{profile.alamat}</p>
        <p className="text-[11px] text-slate-800 leading-snug">
          E-mail : {profile.email} &nbsp; Website : {profile.website} &nbsp; NSS : {profile.nss}
        </p>
      </div>
    </div>
  );
}
