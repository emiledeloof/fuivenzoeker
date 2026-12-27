import { Section } from "./section";

/** Change privacy-nl.tsx along with this text. */
export function PrivacyEn() {
  return (
    <>
      <h1>Privacy</h1>
      <p>Here you can read what Fuivenzoeker stores about you, who can see it and how you can remove it again.</p>

      <Section title="Who is responsible?">
        {/* TODO before launch: fill in the operator's name and contact address. */}
        <p>
          <mark>[TO BE FILLED IN: name of the operator]</mark>, who can be reached at{" "}
          <mark>[TO BE FILLED IN: contact address]</mark>.
        </p>
      </Section>

      <Section title="What we store">
        <ul>
          <li>Your account: name, username, email address, language and whether your profile is public.</li>
          <li>Your password, only as a hash. Nobody can read the password from it.</li>
          <li>
            Your profile photo, if you choose one. We make it smaller and remove hidden data such as the
            place and the device.
          </li>
          <li>Each time you sign in: the time, your IP address and which browser you use.</li>
          <li>Your friends, friend requests and who you block.</li>
          <li>Which parties you like, where you are going and which invitations you send or receive.</li>
          <li>Your tickets, including those you give back, and when and by whom they were scanned.</li>
          <li>Which organisations you belong to, with your role, and invitations to them sent to your email address.</li>
          <li>Your notifications in the app, and reports you make about something or someone.</li>
        </ul>
        <p>We use this to make the site work and to prevent abuse. We do not sell anything on.</p>
      </Section>

      <Section title="Who sees what?">
        <ul>
          <li>
            Your profile is private until you make it public yourself. Until then, others only see your
            username. Your friends also see your name and photo.
          </li>
          <li>
            If you make your profile public, everyone can see your name and photo. Anyone who knows the web
            address of your photo can always open it, even when your profile is private.
          </li>
          <li>Only your friends see which parties you are going to. Others only see numbers.</li>
          <li>
            If you take a ticket, the admins of the organisation see your name, username, type of ticket and
            when you took it and were scanned on the guest list, even when your profile is private. They can
            download that list. People who scan at the door can also search it.
          </li>
          <li>
            If you are a member of an organisation, its admins see your username and your role. If they invite
            you, they see the email address they entered for that.
          </li>
          <li>Moderators read reports and see who sent them.</li>
          <li>Whoever runs the site technically can access the database and the files.</li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          We only use one cookie to keep you signed in and one to remember the language you choose. There are
          no trackers, advertisements or third-party statistics.
        </p>
      </Section>

      <Section title="For how long?">
        <p>
          We keep your data for as long as your account exists. If you delete your account, we delete your
          profile, photo, friends, tickets and sign-ins straight away. A report you made remains, without your
          name. We cannot delete a guest list that an organisation has already downloaded. Data can remain in
          backups for some time: <mark>[TO BE FILLED IN: how long backups are kept]</mark>.
        </p>
      </Section>

      <Section title="Younger than 18?">
        <p>
          That is why every profile is private by default. In Belgium you can consent to the use of your data on
          a site like this yourself from the age of 13. If you are younger, ask a parent or guardian for
          permission first.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          In your settings you can change and download your data and delete your account. To protect other
          people, the download does not include reports by others about you, nor who has blocked you. If you
          have a question about that, want to object, or cannot get something to work, use the contact address
          above. You can also file a complaint with the{" "}
          <a className="link" href="https://www.dataprotectionauthority.be">
            Belgian Data Protection Authority
          </a>
          .
        </p>
      </Section>
    </>
  );
}
