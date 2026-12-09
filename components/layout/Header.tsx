"use client";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import Brand from "@/components/layout/Brand";
export default function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <header className="header">
        <div className="container nav-wrap">
          <Brand />
          <button
            type="button"
            className="menu-toggle"
            aria-label={open ? "Close navigation" : "Open navigation"}
            aria-controls="primary-navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <nav
            id="primary-navigation"
            className={open ? "nav-links open" : "nav-links"}
            aria-label="Main navigation"
          >
            <a href="#home" onClick={close}>
              Home
            </a>
            <a href="#about" onClick={close}>
              About
            </a>
            <a href="#programmes" onClick={close}>
              Academics
            </a>
            <a href="#mission-vision" onClick={close}>
              Our Values
            </a>
            <a href="#contact" onClick={close}>
              Contact
            </a>
            <a className="nav-admin" href="/admin/login" onClick={close}>
              Admin
            </a>
            <a className="nav-login" href="/portal/login" onClick={close}>
              Parent &amp; Teacher Portal <ArrowRight size={15} />
            </a>
          </nav>
        </div>
      </header>
    </>
  );
}
