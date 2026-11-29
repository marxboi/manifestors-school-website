import { CalendarDays, BookOpen, Users } from "lucide-react";
import { school } from "@/data/school";
const items = [
  {
    title: "A connected community",
    text: "Helping families and educators stay informed and involved.",
    icon: Users,
  },
  {
    title: "Learning and progress",
    text: "Keeping the focus on each learner's development and achievement.",
    icon: BookOpen,
  },
  {
    title: "Important updates",
    text: "A central place for school news, events and announcements.",
    icon: CalendarDays,
  },
];
export default function Features() {
  return (
    <section className="features section">
      <div className="container features-grid">
        <div>
          <div className="section-kicker">SCHOOL &amp; FAMILY CONNECTION</div>
          <h2>
            Working together for
            <br />
            <em>every learner.</em>
          </h2>
          <p>
            We believe communication between the school and families plays an
            important role in a child's educational journey at {school.name}.
          </p>
          <a className="text-link" href="#contact">
            Get in touch
          </a>
        </div>
        <div className="feature-list">
          {items.map(({ title, text, icon: Icon }) => (
            <div className="feature-item" key={title}>
              <span>
                <Icon />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
