// ES Module version for frontend (Vite)
// evaluations
export const EvaluationKind = Object.freeze({
    AppEvaluation: 'application',
    BnEvaluation: 'currentBn',
    Resignation: 'resignation',
});

export const AppEvaluationConsensus = Object.freeze({
    Pass: 'pass',
    Fail: 'fail',
});

export const BnEvaluationConsensus = Object.freeze({
    FullBn: 'fullBn',
    ProbationBn: 'probationBn',
    RemoveFromBn: 'removeFromBn',
    RemainInNat: 'remainInNat',
    MoveToBn: 'moveToBn',
    RemoveFromNat: 'removeFromNat',
});

export const ResignationConsensus = Object.freeze({
    ResignedOnGoodTerms: 'resignedOnGoodTerms',
    ResignedOnStandardTerms: 'resignedOnStandardTerms',
});

export const BnEvaluationAddition = Object.freeze({
    LowActivityWarning: 'lowActivityWarning',
    BehaviorWarning: 'behaviorWarning',
    MapQualityWarning: 'mapQualityWarning',
    ModdingQualityWarning: 'moddingQualityWarning',
    None: 'none',
});

export const Cooldown = Object.freeze({
    None: 'none',
    Reduced: 'reduced',
    Standard: 'standard',
    Extended: 'extended',
});

export const PenaltyType = Object.freeze({
    MappingQuality: 'mappingQuality',
    ModdingQuality: 'moddingQuality',
    Behavior: 'behavior',
    Other: 'other',
});

export const PenaltySeverity = Object.freeze({
    Minor: 'minor',
    Moderate: 'moderate',
    Major: 'major',
    Severe: 'severe',
});

export const RiskLevel = Object.freeze({
    Low: 'LOW',
    Medium: 'MEDIUM',
    High: 'HIGH',
});

export const VisualContentConsiderations = [
    { name: 'sexualMinors', text: 'sexual content involving or targeted at minors', active: true },
    { name: 'gore', text: 'excessive violence, gore, dismemberment, decapitation, or maiming', active: true },
    { name: 'sexualInnuendo', text: 'significant sexual innuendo', active: true },
    { name: 'sexualPosturing', text: 'sexual posturing or solicitation', active: true },
    { name: 'erotic', text: 'erotic content or graphic displays of sexuality', active: true },
    { name: 'drugs', text: 'examples of drug use, preparation, or identification with illicit drug subculture', active: true },
    { name: 'inflammatory', text: 'depictions of deliberately inflammatory political, cultural, religious, or social content', active: true },
    { name: 'suicide', text: 'imagery depicting suicidal or self-harming behaviour, including preparation or imminent attempts', active: true },
    { name: 'other', text: 'other (specify in comment)', active: true },
];

// preferences
export const GenrePreferences = ['rock', 'pop', 'novelty', 'hip hop', 'electronic', 'metal', 'classical', 'folk', 'jazz', 'vocaloid', 'other'];
export const LanguagePreferences = ['instrumental', 'english', 'japanese', 'korean', 'chinese', 'other'];
export const DetailPreferences = ['anime', 'featured artist', 'game', 'movie', 'tv', 'doujin', 'cover', 'remix'];
export const MapperPreferences = ['new mapper', 'experienced mapper'];
export const OsuStylePreferences = ['simple', 'tech', 'alternating', 'conceptual', 'other'];
export const TaikoStylePreferences = ['simple', 'tech', 'SV heavy', 'double BPM', 'gimmick', 'other'];
export const CatchStylePreferences = ['simple', 'tech', 'hyperdashless', 'low AR', 'high CS', 'other'];
export const ManiaStylePreferences = ['rice', 'long notes', 'hybrid', 'SV heavy', 'dump', 'other'];
export const ManiaKeymodePreferences = ['4K', '7K', 'other keymode'];
export const Languages = ['afrikaans', 'arabic', 'belarusian', 'cantonese', 'catalan', 'chinese', 'danish', 'dutch', 'estonian', 'filipino', 'finnish', 'french', 'galician', 'german', 'hebrew', 'indonesian', 'italian', 'japanese', 'korean', 'lithuanian', 'malay', 'polish', 'portuguese', 'romanian', 'russian', 'serbian', 'spanish', 'swedish', 'telugu', 'thai', 'turkish', 'ukrainian', 'urdu', 'vietnamese'];

// bump MAX_YEAR each year, and VERSION when recap stats change (marks old recaps as outdated)
export const BnRecap = {
    MIN_YEAR: 2021,
    MAX_YEAR: 2026,
    VERSION: 1,
    CONCURRENCY: 1,
    SR_DRAIN_MIN_COVERAGE: 0.8,
    // data that wasn't collected yet, everything else is enabled
    YEAR_FEATURES: {
        2021: { genreLanguage: false, srDrain: false },
        2022: { srDrain: false },
    },
};

// Default export
const enums = {
    EvaluationKind,
    AppEvaluationConsensus,
    BnEvaluationConsensus,
    ResignationConsensus,
    BnEvaluationAddition,
    PenaltyType,
    PenaltySeverity,
    RiskLevel,
    Cooldown,
    VisualContentConsiderations,
    GenrePreferences,
    LanguagePreferences,
    DetailPreferences,
    MapperPreferences,
    OsuStylePreferences,
    TaikoStylePreferences,
    CatchStylePreferences,
    ManiaStylePreferences,
    ManiaKeymodePreferences,
    Languages,
    BnRecap,
};

export default enums; 