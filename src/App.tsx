import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import {
  FiAlertTriangle,
  FiArrowLeft,
  FiArrowRight,
  FiCheck,
  FiMoon,
  FiPlus,
  FiRefreshCw,
  FiRotateCcw,
  FiShare2,
  FiSun,
  FiTarget,
  FiUser,
  FiUsers,
  FiVolume2,
  FiVolumeX,
  FiX,
} from "react-icons/fi";
import "./App.css";

type Team = 0 | 1;
type MatchMode = "singles" | "doubles";
type CourtSide = "left" | "right";
type MatchSnapshot = {
  mode: MatchMode | null;
  scores: [number, number];
  servingTeam: Team;
  serverNumber: 1 | 2;
  openingServe: boolean;
  serveCourt: CourtSide;
  winner: Team | null;
};
type MatchState = MatchSnapshot & { history: MatchSnapshot[] };
type Action =
  | { type: "start"; mode: MatchMode }
  | { type: "point" }
  | { type: "fault" }
  | { type: "undo" }
  | { type: "reset" };

const initialState: MatchState = {
  mode: null,
  scores: [0, 0],
  servingTeam: 0,
  serverNumber: 2,
  openingServe: true,
  serveCourt: "right",
  winner: null,
  history: [],
};

const matchStorageKey = "rally-score.match.v1";
const matchStorageVersion = 1;
const wakeLockStorageKey = "rally-score.screen-awake.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMatchSnapshot(value: unknown): value is MatchSnapshot {
  if (!isRecord(value) || !Array.isArray(value.scores) || value.scores.length !== 2) {
    return false;
  }

  const [firstScore, secondScore] = value.scores;
  const mode = value.mode;
  const serverNumber = value.serverNumber;
  const winner = value.winner;

  return (
    (mode === null || mode === "singles" || mode === "doubles") &&
    value.scores.every(
      (score: unknown) =>
        typeof score === "number" && Number.isSafeInteger(score) && score >= 0,
    ) &&
    typeof firstScore === "number" &&
    typeof secondScore === "number" &&
    isTeam(value.servingTeam) &&
    (serverNumber === 1 || serverNumber === 2) &&
    (mode !== "singles" || serverNumber === 1) &&
    typeof value.openingServe === "boolean" &&
    (value.serveCourt === "left" || value.serveCourt === "right") &&
    (winner === null || isTeam(winner))
  );
}

function isMatchState(value: unknown): value is MatchState {
  if (!isRecord(value)) {
    return false;
  }

  const history = value.history;
  return (
    Array.isArray(history) &&
    history.length <= 30 &&
    isMatchSnapshot(value) &&
    history.every(isMatchSnapshot)
  );
}

function readStoredMatch(): { state: MatchState; warning: string | null } {
  if (typeof window === "undefined") {
    return { state: initialState, warning: null };
  }

  try {
    const stored = window.localStorage.getItem(matchStorageKey);
    if (stored === null) {
      return { state: initialState, warning: null };
    }

    const parsed: unknown = JSON.parse(stored);
    if (
      !isRecord(parsed) ||
      parsed.version !== matchStorageVersion ||
      !isMatchState(parsed.match)
    ) {
      return {
        state: initialState,
        warning: "保存データを読み込めなかったため、新しい状態で開始しました。",
      };
    }

    return { state: parsed.match, warning: null };
  } catch {
    return {
      state: initialState,
      warning: "保存データを読み込めなかったため、新しい状態で開始しました。",
    };
  }
}

function readWakeLockPreference(): { enabled: boolean; warning: string | null } {
  if (typeof window === "undefined") {
    return { enabled: false, warning: null };
  }

  try {
    const stored = window.localStorage.getItem(wakeLockStorageKey);
    if (stored !== null && stored !== "true" && stored !== "false") {
      return {
        enabled: false,
        warning: "保存されている画面維持の設定が無効なため、OFFにしました。",
      };
    }

    return {
      enabled: stored === "true",
      warning: null,
    };
  } catch {
    return {
      enabled: false,
      warning: "画面維持の設定を読み込めませんでした。",
    };
  }
}

function isTeam(value: unknown): value is Team {
  return value === 0 || value === 1;
}

const teams: Array<{
  id: Team;
  name: string;
  label: string;
  initials: string;
  color: "green" | "coral";
}> = [
  { id: 0, name: "GREEN SIDE", label: "グリーン", initials: "G", color: "green" },
  { id: 1, name: "CORAL SIDE", label: "コーラル", initials: "C", color: "coral" },
];

function snapshot({ history: _history, ...current }: MatchState): MatchSnapshot {
  return current;
}

function recordHistory(state: MatchState): MatchSnapshot[] {
  return [...state.history, snapshot(state)].slice(-30);
}

function matchReducer(state: MatchState, action: Action): MatchState {
  if (action.type === "undo") {
    const previous = state.history.at(-1);
    return previous
      ? { ...previous, history: state.history.slice(0, -1) }
      : state;
  }

  if (action.type === "start") {
    return {
      ...initialState,
      mode: action.mode,
      serverNumber: action.mode === "doubles" ? 2 : 1,
    };
  }

  if (action.type === "reset") {
    return {
      ...initialState,
      mode: state.mode,
      serverNumber: state.mode === "doubles" ? 2 : 1,
      history: recordHistory(state),
    };
  }

  if (state.mode === null || state.winner !== null) {
    return state;
  }

  const history = recordHistory(state);
  if (action.type === "fault") {
    if (state.mode === "singles") {
      const servingTeam: Team = state.servingTeam === 0 ? 1 : 0;
      return {
        ...state,
        servingTeam,
        serverNumber: 1,
        openingServe: false,
        serveCourt: state.scores[servingTeam] % 2 === 0 ? "right" : "left",
        history,
      };
    }

    if (state.openingServe || state.serverNumber === 2) {
      return {
        ...state,
        servingTeam: state.servingTeam === 0 ? 1 : 0,
        serverNumber: 1,
        openingServe: false,
        serveCourt: "right",
        history,
      };
    }

    return {
      ...state,
      serverNumber: 2,
      serveCourt: state.serveCourt === "right" ? "left" : "right",
      history,
    };
  }

  const scores: [number, number] = [...state.scores];
  scores[state.servingTeam] += 1;
  const otherTeam: Team = state.servingTeam === 0 ? 1 : 0;
  const winner =
    scores[state.servingTeam] >= 11 &&
    scores[state.servingTeam] - scores[otherTeam] >= 2
      ? state.servingTeam
      : null;

  return {
    ...state,
    scores,
    winner,
    openingServe: false,
    serveCourt: state.serveCourt === "right" ? "left" : "right",
    history,
  };
}

function App() {
  const [storedMatch] = useState(readStoredMatch);
  const [match, dispatch] = useReducer(matchReducer, storedMatch.state);
  const [selectedMode, setSelectedMode] = useState<MatchMode | null>(null);
  const [showModePicker, setShowModePicker] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [storageLoadWarning, setStorageLoadWarning] = useState(storedMatch.warning);
  const [storageSaveError, setStorageSaveError] = useState<string | null>(null);
  const screenWakeLockSupported =
    typeof navigator !== "undefined" && "wakeLock" in navigator;
  const [storedWakeLockPreference] = useState(readWakeLockPreference);
  const [keepScreenOn, setKeepScreenOn] = useState(
    screenWakeLockSupported && storedWakeLockPreference.enabled,
  );
  const wakeLockPreferenceRef = useRef(keepScreenOn);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const wakeLockRequestIdRef = useRef(0);
  const [wakeLockError, setWakeLockError] = useState(
    screenWakeLockSupported
      ? null
      : "このブラウザーでは画面維持機能を利用できません。",
  );
  const [wakeLockPreferenceError, setWakeLockPreferenceError] = useState(
    storedWakeLockPreference.warning,
  );
  const speechSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined";
  const shareSupported =
    typeof navigator !== "undefined" && typeof navigator.share === "function";
  const serveCourt = match.serveCourt;
  const isSelectingMode = match.mode === null || showModePicker;

  const updateWakeLockPreference = useCallback((enabled: boolean) => {
    wakeLockPreferenceRef.current = enabled;
    setKeepScreenOn(enabled);

    try {
      window.localStorage.setItem(wakeLockStorageKey, String(enabled));
      setWakeLockPreferenceError(null);
    } catch {
      setWakeLockPreferenceError("画面維持の設定を端末に保存できませんでした。");
    }
  }, []);

  const releaseWakeLock = useCallback((reportError = true) => {
    wakeLockRequestIdRef.current += 1;
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (!sentinel) {
      return;
    }

    void sentinel.release().catch((error: unknown) => {
      const message =
        error instanceof Error ? error.message : "原因を特定できないエラーです。";
      if (reportError) {
        setWakeLockError(`画面維持を解除できませんでした: ${message}`);
      } else {
        console.error("Failed to release the screen wake lock.", error);
      }
    });
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (
      !screenWakeLockSupported ||
      !wakeLockPreferenceRef.current ||
      document.visibilityState !== "visible"
    ) {
      return;
    }

    if (wakeLockRef.current && !wakeLockRef.current.released) {
      return;
    }
    wakeLockRef.current = null;

    const requestId = ++wakeLockRequestIdRef.current;
    try {
      const sentinel = await navigator.wakeLock.request("screen");
      if (
        requestId !== wakeLockRequestIdRef.current ||
        !wakeLockPreferenceRef.current ||
        document.visibilityState !== "visible"
      ) {
        void sentinel.release().catch((error: unknown) => {
          console.error("Failed to release a stale screen wake lock.", error);
        });
        return;
      }

      wakeLockRef.current = sentinel;
      setWakeLockError(null);
      sentinel.addEventListener(
        "release",
        () => {
          if (wakeLockRef.current !== sentinel) {
            return;
          }

          wakeLockRef.current = null;
          if (
            document.visibilityState === "visible" &&
            wakeLockPreferenceRef.current
          ) {
            updateWakeLockPreference(false);
            setWakeLockError(
              "画面維持がシステムによって解除されました。必要なら設定をもう一度ONにしてください。",
            );
          }
        },
        { once: true },
      );
    } catch (error) {
      if (requestId !== wakeLockRequestIdRef.current) {
        return;
      }

      updateWakeLockPreference(false);
      const details = error instanceof Error ? `: ${error.message}` : "";
      setWakeLockError(`画面維持を有効にできませんでした${details}`);
    }
  }, [screenWakeLockSupported, updateWakeLockPreference]);

  useEffect(() => {
    if (!keepScreenOn || !screenWakeLockSupported) {
      return;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void requestWakeLock();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    const requestFrame = window.requestAnimationFrame(() => {
      void requestWakeLock();
    });
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.cancelAnimationFrame(requestFrame);
      releaseWakeLock(false);
    };
  }, [
    keepScreenOn,
    releaseWakeLock,
    requestWakeLock,
    screenWakeLockSupported,
  ]);

  const dispatchMatch = (action: Action): MatchState => {
    const nextMatch = matchReducer(match, action);
    dispatch(action);
    try {
      window.localStorage.setItem(
        matchStorageKey,
        JSON.stringify({ version: matchStorageVersion, match: nextMatch }),
      );
      setStorageSaveError(null);
    } catch {
      setStorageSaveError(
        "試合状態を端末に保存できませんでした。再読込すると変更が失われる可能性があります。",
      );
    }

    if (match.winner === null && nextMatch.winner !== null && keepScreenOn) {
      updateWakeLockPreference(false);
      releaseWakeLock();
    }
    return nextMatch;
  };

  const speakScoreCall = (scoreState: MatchSnapshot) => {
    if (!speechSupported || scoreState.mode === null) {
      return;
    }

    const receiver: Team = scoreState.servingTeam === 0 ? 1 : 0;
    const call = [
      scoreState.scores[scoreState.servingTeam],
      scoreState.scores[receiver],
      ...(scoreState.mode === "doubles" ? [scoreState.serverNumber] : []),
      `${scoreState.serveCourt} court`,
    ].join(", ");

    try {
      const utterance = new SpeechSynthesisUtterance(call);
      utterance.lang = "en-US";
      utterance.rate = 0.9;
      utterance.onerror = (event) => {
        if (event.error !== "canceled") {
          setVoiceError("音声コールを再生できません。ブラウザの音声設定をご確認ください。");
        }
      };
      setVoiceError(null);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      setVoiceError(
        error instanceof Error
          ? `音声コールを再生できません: ${error.message}`
          : "音声コールを再生できません。",
      );
    }
  };

  const recordTeamResult = (team: Team) => {
    const action: Action = team === match.servingTeam
      ? { type: "point" }
      : { type: "fault" };
    const nextMatch = dispatchMatch(action);

    if (voiceEnabled) {
      speakScoreCall(nextMatch);
    }
  };

  const shareMatch = async () => {
    if (!shareSupported) {
      return;
    }

    const text = match.mode === null
      ? "ピックルボールのスコアを記録できるアプリです。"
      : (() => {
          const servingTeam = teams[match.servingTeam];
          const scoreCall = [
            match.scores[match.servingTeam],
            match.scores[match.servingTeam === 0 ? 1 : 0],
            ...(match.mode === "doubles" ? [match.serverNumber] : []),
          ].join("–");
          const details = [
            `試合形式: ${match.mode === "singles" ? "シングルス" : "ダブルス"}`,
            `${teams[0].label} ${match.scores[0]} - ${teams[1].label} ${match.scores[1]}`,
            `コール: ${scoreCall}`,
            `サーブ: ${servingTeam.label} チーム、${match.serveCourt === "right" ? "右" : "左"}コート${match.mode === "doubles" ? `、サーバー ${match.serverNumber}` : ""}`,
            ...(match.winner === null ? [] : [`勝利: ${teams[match.winner].label} チーム`]),
          ];
          return `ピックルボールのスコア\n${details.join("\n")}`;
        })();

    try {
      await navigator.share({
        title: "Pickleball Score",
        text,
        url: window.location.href,
      });
      setShareError(null);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }

      setShareError(
        error instanceof Error
          ? `スコアを共有できませんでした: ${error.message}`
          : "スコアを共有できませんでした。",
      );
    }
  };

  const statusLabel =
    match.mode === null
      ? "READY TO PLAY"
      : match.winner === null
        ? "MATCH IN PROGRESS"
        : "GAME COMPLETE";

  return (
    <main className="app-shell" data-theme="pickle">
      <header className="navbar app-navbar">
        <div className="navbar-start">
          <a className="brand" href="#" aria-label="Pickleball Score ホーム">
            <span className="brand-mark"><FiTarget aria-hidden="true" /></span>
            <span className="brand-name">pickleball<span>.</span></span>
          </a>
        </div>
        <div className="navbar-end app-navbar-actions">
          <span className={`badge ${match.mode ? "badge-success badge-soft" : "badge-ghost"} status-badge`}>
            <span className="status-dot" />
            {statusLabel}
          </span>
          <button
            className="btn btn-sm btn-ghost share-toggle"
            type="button"
            disabled={!shareSupported}
            aria-label={match.mode === null ? "アプリを共有" : "試合スコアを共有"}
            title={
              shareSupported
                ? match.mode === null
                  ? "アプリのリンクを共有します"
                  : "試合スコアとこのページのリンクを共有します"
                : "このブラウザーでは共有機能を利用できません"
            }
            onClick={() => void shareMatch()}
          >
            <FiShare2 aria-hidden="true" />
            <span>SHARE</span>
          </button>
          <button
            className={`btn btn-sm ${voiceEnabled ? "btn-success btn-soft" : "btn-ghost"} voice-toggle`}
            type="button"
            disabled={!speechSupported}
            aria-label={`英語の音声コール ${voiceEnabled ? "オン" : "オフ"}`}
            aria-pressed={voiceEnabled}
            title={speechSupported ? "英語でスコアを読み上げます" : "このブラウザは音声コールに対応していません"}
            onClick={() => {
              if (voiceEnabled) {
                window.speechSynthesis.cancel();
              }
              setVoiceError(null);
              setVoiceEnabled(!voiceEnabled);
            }}
          >
            {voiceEnabled ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}
            <span>{speechSupported ? `VOICE ${voiceEnabled ? "ON" : "OFF"}` : "VOICE N/A"}</span>
          </button>
          <button
            className={`btn btn-sm ${keepScreenOn ? "btn-success btn-soft" : "btn-ghost"} wake-lock-toggle`}
            type="button"
            disabled={!screenWakeLockSupported}
            aria-label={`画面維持 ${keepScreenOn ? "オン" : "オフ"}`}
            aria-pressed={keepScreenOn}
            title={
              screenWakeLockSupported
                ? "画面が暗くならないようにします"
                : "このブラウザーでは画面維持機能を利用できません"
            }
            onClick={() => {
              const nextEnabled = !keepScreenOn;
              updateWakeLockPreference(nextEnabled);
              setWakeLockError(null);
              if (!nextEnabled) {
                releaseWakeLock();
              }
            }}
          >
            {keepScreenOn ? <FiSun aria-hidden="true" /> : <FiMoon aria-hidden="true" />}
            <span>
              {!screenWakeLockSupported
                ? "SCREEN N/A"
                : `SCREEN ${keepScreenOn ? "ON" : "OFF"}`}
            </span>
          </button>
          {match.mode && !showModePicker && (
            <button
              className="btn btn-square btn-ghost reset-button"
              type="button"
              aria-label="試合をリセット"
              title="試合をリセット"
              onClick={() => dispatchMatch({ type: "reset" })}
            >
              <FiRefreshCw aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      <div className="app-container">
        {voiceError && (
          <div className="alert alert-error voice-feedback" role="status">
            <FiVolumeX aria-hidden="true" />
            <span>{voiceError}</span>
          </div>
        )}
        {shareError && (
          <div className="alert alert-error share-feedback" role="status">
            <FiAlertTriangle aria-hidden="true" />
            <span>{shareError}</span>
            <button
              className="btn btn-ghost btn-xs"
              type="button"
              aria-label="共有エラーの通知を閉じる"
              onClick={() => setShareError(null)}
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
        )}
        {wakeLockError && (
          <div className="alert alert-warning wake-lock-feedback" role="status">
            <FiAlertTriangle aria-hidden="true" />
            <span>{wakeLockError}</span>
            <button
              className="btn btn-ghost btn-xs"
              type="button"
              aria-label="画面維持の通知を閉じる"
              onClick={() => setWakeLockError(null)}
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
        )}
        {(storageLoadWarning || storageSaveError || wakeLockPreferenceError) && (
          <div className="alert alert-warning persistence-feedback" role="status">
            <FiAlertTriangle aria-hidden="true" />
            <div>
              {storageLoadWarning && <p>{storageLoadWarning}</p>}
              {storageSaveError && <p>{storageSaveError}</p>}
              {wakeLockPreferenceError && <p>{wakeLockPreferenceError}</p>}
            </div>
            <button
              className="btn btn-ghost btn-xs"
              type="button"
              aria-label="保存に関する通知を閉じる"
              onClick={() => {
                setStorageLoadWarning(null);
                setStorageSaveError(null);
                setWakeLockPreferenceError(null);
              }}
            >
              <FiX aria-hidden="true" />
            </button>
          </div>
        )}

        {isSelectingMode ? (
          <section className="setup-stage" aria-labelledby="page-title">
            <div className="setup-heading">
              <span className="badge badge-outline">READY WHEN YOU ARE</span>
              <h1 id="page-title" className="setup-title">
                {showModePicker ? "試合形式を変更" : "まずは試合形式を選択"}
              </h1>
              <p className="setup-subtitle">
                {showModePicker
                  ? "変更後は、0–0から新しい試合を始めます。"
                  : "今日のゲームは、どちらでプレーしますか？"}
              </p>
            </div>

            {showModePicker && (
              <button
                className="btn btn-ghost btn-sm back-to-match-button"
                type="button"
                onClick={() => setShowModePicker(false)}
              >
                <FiArrowLeft aria-hidden="true" />
                BACK TO MATCH
              </button>
            )}

            <div className="mode-grid" role="group" aria-label="試合形式">
              <button
                className={`card mode-card ${selectedMode === "singles" ? "mode-card-selected" : ""}`}
                type="button"
                aria-pressed={selectedMode === "singles"}
                onClick={() => setSelectedMode("singles")}
              >
                <div className="card-body">
                  <div className="mode-card-top">
                    <span className="mode-icon"><FiUser aria-hidden="true" /></span>
                    {selectedMode === "singles" ? (
                      <span className="badge badge-success"><FiCheck aria-hidden="true" /> 選択中</span>
                    ) : (
                      <span className="badge badge-outline">1 VS 1</span>
                    )}
                  </div>
                  <h2 className="card-title">シングルス</h2>
                  <p className="mode-description">1人 対 1人</p>
                  <p className="mode-detail">サーバーの点数で左右の位置が決まります</p>
                </div>
              </button>

              <button
                className={`card mode-card ${selectedMode === "doubles" ? "mode-card-selected" : ""}`}
                type="button"
                aria-pressed={selectedMode === "doubles"}
                onClick={() => setSelectedMode("doubles")}
              >
                <div className="card-body">
                  <div className="mode-card-top">
                    <span className="mode-icon"><FiUsers aria-hidden="true" /></span>
                    {selectedMode === "doubles" ? (
                      <span className="badge badge-success"><FiCheck aria-hidden="true" /> 選択中</span>
                    ) : (
                      <span className="badge badge-outline">2 VS 2</span>
                    )}
                  </div>
                  <h2 className="card-title">ダブルス</h2>
                  <p className="mode-description">2人 対 2人</p>
                  <p className="mode-detail">サーバー1・2の順でサーブします</p>
                </div>
              </button>
            </div>

            <div className="alert alert-info rule-summary">
              <FiCheck aria-hidden="true" />
              <div>
                <strong>サイドアウト制 · 1セット11点</strong>
                <p>得点できるのはサーブ側のみです。</p>
              </div>
            </div>

            <button
              className="btn btn-primary btn-lg btn-block start-match-button"
              type="button"
              disabled={selectedMode === null}
              onClick={() => {
                if (selectedMode !== null) {
                  dispatchMatch({ type: "start", mode: selectedMode });
                  setShowModePicker(false);
                }
              }}
            >
              {showModePicker ? "START NEW MATCH" : "MATCH START"}
              <FiArrowRight aria-hidden="true" />
            </button>
            <p className="setup-footnote">
              {showModePicker
                ? "試合に戻る場合は、上のボタンを押してください"
                : "試合中は加点・フォルト・取り消しを記録できます"}
            </p>
          </section>
        ) : (
          <section className="match-stage" aria-labelledby="page-title">
            <div className="match-heading">
              <div className="match-heading-copy">
                <span className="badge badge-outline">SIDE-OUT SCORING</span>
                <h1 id="page-title">
                  {match.winner === null ? "Keep the rally going." : "Game, set, match."}
                </h1>
                <p>
                  {match.winner === null
                    ? "得点できるのはサーブ側だけです。"
                    : `${teams[match.winner].label}チームの勝利！`}
                </p>
              </div>
              <div className="match-format-stack">
                <div className="match-format">
                  <span className="badge badge-primary mode-badge">
                    {match.mode === "singles" ? <FiUser aria-hidden="true" /> : <FiUsers aria-hidden="true" />}
                    {match.mode === "singles" ? "SINGLES" : "DOUBLES"}
                  </span>
                  <span className="format-rule">11 POINTS</span>
                </div>
                <button
                  className="btn btn-ghost btn-xs change-format-button"
                  type="button"
                  onClick={() => {
                    setSelectedMode(match.mode);
                    setShowModePicker(true);
                  }}
                >
                  CHANGE FORMAT
                </button>
              </div>
            </div>

            {match.winner !== null && (
              <div className="alert alert-success winner-alert">
                <FiCheck aria-hidden="true" />
                <span>{teams[match.winner].label}チームの勝利！</span>
              </div>
            )}

            <section className="card scoreboard" aria-label="試合スコア">
              <div className="scoreboard-top">
                <span className="badge badge-success badge-soft">
                  <span className="status-dot" />
                  GAME 01
                </span>
                <span className="badge badge-ghost">FIRST TO 11</span>
              </div>

              <div className="score-grid">
                {teams.map((team) => {
                  const isServing = match.servingTeam === team.id;
                  const advancesToSecondServer =
                    match.mode === "doubles" &&
                    !match.openingServe &&
                    match.serverNumber === 1;
                  const receiverAction = advancesToSecondServer
                    ? "FAULT · SERVER 2"
                    : "FAULT · SIDE OUT";

                  return (
                    <article
                      className={`card team-card team-${team.color} ${isServing ? "team-card-serving" : ""}`}
                      key={team.name}
                    >
                      <div className="team-card-heading">
                        <div className={`avatar placeholder team-avatar team-avatar-${team.color}`}>
                          <div><span>{team.initials}</span></div>
                        </div>
                        <div className="team-copy">
                          <span className="team-kicker">{team.name}</span>
                          <strong>{team.label} チーム</strong>
                        </div>
                        {isServing ? (
                          <span className="badge badge-success badge-soft serving-badge">
                            <FiTarget aria-hidden="true" /> SERVING
                          </span>
                        ) : (
                          <span className="badge badge-ghost receiving-badge">RECEIVING</span>
                        )}
                      </div>

                      <div className="team-score-row">
                        <span className="team-score" aria-label={`${team.label} ${match.scores[team.id]}点`}>
                          {match.scores[team.id].toString().padStart(2, "0")}
                        </span>
                        {isServing && match.mode === "doubles" && (
                          <span className="badge badge-outline server-number" aria-label={`サーバー ${match.serverNumber}`}>
                            SERVER {match.serverNumber}
                          </span>
                        )}
                      </div>

                      <button
                        className={`btn btn-lg btn-block team-action ${isServing ? "btn-success" : "btn-outline receiver-action"}`}
                        type="button"
                        disabled={match.winner !== null}
                        onClick={() => recordTeamResult(team.id)}
                        aria-label={
                          isServing
                            ? `${team.label}チームに1点追加`
                            : advancesToSecondServer
                              ? "サーバーのフォルトを記録して2番サーバーへ"
                              : `${team.label}チームがサーブ権を獲得`
                        }
                      >
                        {isServing ? (
                          <><FiPlus aria-hidden="true" /> POINT +1</>
                        ) : (
                          <><FiArrowRight aria-hidden="true" /> {receiverAction}</>
                        )}
                      </button>
                    </article>
                  );
                })}
              </div>

              <div className="scoreboard-footer">
                <span className="score-note"><FiTarget aria-hidden="true" /> サーブ側だけが得点</span>
                <span className="badge badge-ghost score-call-label">
                  CALL {match.scores[match.servingTeam]}–{match.scores[match.servingTeam === 0 ? 1 : 0]}
                  {match.mode === "doubles" && `–${match.serverNumber}`}
                </span>
              </div>
            </section>

            <section className="card serve-card" aria-label="現在のサーブ位置">
              <div className="card-body serve-card-body">
                <div className="serve-position-copy">
                  <span className="badge badge-outline">CURRENT SERVE POSITION</span>
                  <h2>{serveCourt.toUpperCase()} COURT</h2>
                  <p>
                    {match.mode === "doubles"
                      ? `サーバー ${match.serverNumber} · ${teams[match.servingTeam].label} チーム`
                      : `${teams[match.servingTeam].label} チームのサーブ`}
                  </p>
                  <span className="serve-rule-hint">
                    {match.mode === "singles"
                      ? "偶数スコアは右、奇数スコアは左"
                      : "サーバーとスコアで左右の位置が決まります"}
                  </span>
                </div>
                <div
                  className={`mini-court target-${serveCourt}`}
                  role="img"
                  aria-label={`${serveCourt === "right" ? "右" : "左"}コートからサーブ。対角の相手コートへ`}
                >
                  <span className="court-label receiver-label">相手側</span>
                  <div className="court-half receiver-half">
                    <span className={`court-cell ${serveCourt === "right" ? "target-cell" : ""}`}>LEFT</span>
                    <span className={`court-cell ${serveCourt === "left" ? "target-cell" : ""}`}>RIGHT</span>
                  </div>
                  <span className="court-net"><span>NET</span></span>
                  <div className="court-half serving-half">
                    <span className={`court-cell ${serveCourt === "left" ? "active-serve" : ""}`}>LEFT</span>
                    <span className={`court-cell ${serveCourt === "right" ? "active-serve" : ""}`}>RIGHT</span>
                  </div>
                  <span className="court-label serving-label">サーブ側</span>
                </div>
              </div>
            </section>

            <div className="match-actions">
              <button
                className="btn btn-outline btn-sm"
                type="button"
                onClick={() => dispatchMatch({ type: "undo" })}
                disabled={match.history.length === 0}
              >
                <FiRotateCcw aria-hidden="true" /> UNDO
              </button>
              <button
                className="btn btn-primary btn-sm call-score-button"
                type="button"
                disabled={!speechSupported}
                aria-label="現在のスコアを英語でコール"
                title="現在のスコアを英語で読み上げます"
                onClick={() => speakScoreCall(match)}
              >
                <FiVolume2 aria-hidden="true" /> CALL SCORE
              </button>
            </div>
            <p className="interaction-hint">
              {match.winner !== null
                ? "試合終了 · 11点先取"
                : `サーブ側ボタン：+1点 · レシーブ側ボタン：得点なしで${match.mode === "doubles" && !match.openingServe && match.serverNumber === 1 ? "2番サーバーへ" : "サイドアウト"}`}
            </p>
          </section>
        )}
      </div>
    </main>
  );
}

export default App;
