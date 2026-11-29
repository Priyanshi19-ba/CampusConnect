# CampusConnect

A full-stack campus lost-and-found portal built with **React (Vite)**, **Node.js/Express**, and **SQLite**, featuring hidden ownership verification questions and answers.

## Features
- **Student & Admin Authentication:** Login and registration flows with quick demo login options.
- **Lost & Found Reporting:** Post lost or found items with public descriptions while keeping the ownership verification question and secret answer hidden from the public feed.
- **Search & Filtering:** Filter reports by keyword, location, or type (`lost` / `found`).
- **Ownership Verification Claims:** Submit claims with answers and contact details via a modal, and approve or reject claims after comparing answers.

## Tech Stack
- **Frontend:** React, Vite, Axios
- **Backend:** Node.js, Express
- **Database:** SQLite

## Running Locally

### 1. Backend
```bash
cd backend
npm install
node server.js
