import { Mail, MapPin, Phone } from "lucide-react";
import { school } from "@/data/school";
export default function Contact() {
  return (
    <section className="contact section" id="contact">
      <div className="container contact-panel">
        <div>
          <div className="section-kicker">GET IN TOUCH</div>
          <h2>
            Your child’s journey
            <br />
            <em>starts here.</em>
          </h2>
          <p>
            Speak with the school for admission enquiries, general information
            and assistance.
          </p>
          <a className="btn btn-purple" href={`tel:${school.phone[0]}`}>
            Call the school <Phone size={16} />
          </a>
        </div>
        <div className="contact-details">
          <div>
            <MapPin />
            <span>
              <b>Visit us</b>
              <small>{school.address}</small>
            </span>
          </div>
          {school.phone.map((number) => (
            <div key={number}>
              <Phone />
              <span>
                <b>Call us</b>
                <small>
                  <a href={`tel:${number}`}>{number}</a>
                </small>
              </span>
            </div>
          ))}
          {school.email && (
            <div>
              <Mail />
              <span>
                <b>Email</b>
                <small>{school.email}</small>
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
