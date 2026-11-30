"use client";
import { useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import Brand from "@/components/layout/Brand";
import ParentPortalNotice from "@/components/ui/ParentPortalNotice";
export default function Header() {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <header className="header">
        <div className="container nav-wrap">
          <Brand />
          <button
            className="menu-toggle"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <nav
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
            <button
              className="nav-login"
              onClick={() => {
                setNotice(true);
                close();
              }}
            >
              Parent Portal <ArrowRight size={15} />
            </button>
          </nav>
        </div>
      </header>
      {notice && <ParentPortalNotice onClose={() => setNotice(false)} />}
    </>
  );
}
