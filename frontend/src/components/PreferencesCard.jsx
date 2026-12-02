import useLocalStorage from "../hooks/useLocalStorage";

function PreferencesCard() {
  const [showVerse, setShowVerse] = useLocalStorage("growth.showVerse", true);
  const [showTough, setShowTough] = useLocalStorage("growth.showToughLove", true);

  return (
    <section className="card form-card">
      <h2 className="settings-title">Daily messages</h2>

      <div className="field">
        <label className="check-field" htmlFor="pref-verse">
          <input
            id="pref-verse"
            type="checkbox"
            checked={showVerse !== false}
            onChange={(event) => setShowVerse(event.target.checked)}
          />
          <span>Show a Bible verse when I open the app</span>
        </label>
      </div>

      <div className="field">
        <label className="check-field" htmlFor="pref-tough">
          <input
            id="pref-tough"
            type="checkbox"
            checked={showTough !== false}
            onChange={(event) => setShowTough(event.target.checked)}
          />
          <span>Show the tough-love message on the dashboard</span>
        </label>
        <span className="field-hint">Saved in this browser only, so set it on each device.</span>
      </div>
    </section>
  );
}

export default PreferencesCard;