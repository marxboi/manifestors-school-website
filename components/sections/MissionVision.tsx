import { BookOpen, Eye, Target } from "lucide-react";
import { school } from "@/data/school";
export default function MissionVision() {
  return (
    <section className="mission section" id="mission-vision">
      <div className="container">
        <div className="section-heading centered light">
          <div className="section-kicker">OUR FOUNDATION</div>
          <h2>
            Guided by purpose.
            <br />
            <em>Driven by excellence.</em>
          </h2>
          <p>The principles that shape the Manifestors School community.</p>
        </div>
        <div className="mission-grid">
          <article className="mission-card">
            <div className="mission-symbol">
              <Eye />
            </div>
            <div className="section-kicker">OUR VISION</div>
            <h3>Our Vision</h3>
            <p>{school.vision}</p>
          </article>
          <article className="mission-card vision-card">
            <div className="mission-symbol">
              <Target />
            </div>
            <div className="section-kicker">OUR MISSION</div>
            <h3>Our Mission</h3>
            <p>{school.mission}</p>
          </article>
        </div>
        <div className="values-panel">
          <div className="values-heading">
            <BookOpen />
            <div>
              <span className="section-kicker">THE MANIFESTORS STANDARD</span>
              <h3>Our Core Values</h3>
            </div>
          </div>
          <div className="values-list">
            {school.coreValues.map((value, i) => (
              <span key={value}>
                <b>{String(i + 1).padStart(2, "0")}</b>
                {value}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
