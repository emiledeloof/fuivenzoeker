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
            Your profile photo, if you choose one. We make it smaller and remove hidden data such as the place and the
            device.
          </li>
          <li>Each time you sign in: the time, your IP address and which browser you use.</li>
          <li>Your friends, friend requests and who you block.</li>
          <li>Which parties you like, where you are going and which invitations you send or receive.</li>
          <li>Which organisations you follow.</li>
          <li>Your tickets, including those you give back or pass on, and when and by whom they were scanned.</li>
          <li>Which tickets you are on the waiting list for, and since when.</li>
          <li>
            Which organisations you belong to, with your role, and pending invitations to them that you received or
            sent.
          </li>
          <li>
            Which organisations you created and, until a moderator decides, what you entered to let them check who you
            are.
          </li>
          <li>Your notifications in the app, and reports you make about something or someone.</li>
          <li>
            Which messages you send as an organiser to everyone who is going to a party, and whether a moderator stopped
            them.
          </li>
          <li>Which text in your name or username is on our word list, if any.</li>
          <li>Emails to you that still have to be sent.</li>
          <li>
            Whether a moderator blocked your account, and when. If you are a moderator yourself, also what you decide.
          </li>
        </ul>
        <p>We use this to make the site work and to prevent abuse. We do not sell anything on.</p>
      </Section>

      <Section title="Who sees what?">
        <ul>
          <li>
            Your profile is private until you make it public yourself. Until then, others only see your username. Your
            friends also see your name and photo.
          </li>
          <li>
            If you make your profile public, everyone can see your name and photo. Anyone who knows the web address of
            your photo can always open it, even when your profile is private.
          </li>
          <li>Only your friends see which parties you are going to. Others only see numbers.</li>
          <li>
            Nobody sees which organisations you follow, not even the organisation. Everyone only sees the number of
            followers.
          </li>
          <li>
            If you take a ticket, the admins of the organisation see your name, username, type of ticket and when you
            took it and were scanned on the guest list, even when your profile is private. They can download that list.
            Editors and scanners do not get the list, but can search for a guest by name at the door.
          </li>
          <li>
            Whoever scans at the door also gets a list of the valid tickets on their phone, to be able to go on without
            a connection. It holds the type of ticket, whether it was scanned and a hash of the code, but no names. The
            list disappears when the scan page is closed or the party is over. Check-ins that have not been sent yet
            stay on that phone, without your name, until that has worked.
          </li>
          <li>
            If you pass a ticket on to a friend, they get a notification and an email with your name. From then on, the
            guest list only shows your friend.
          </li>
          <li>
            If you are on a waiting list, only you see your place. The organisation only sees how many people are
            waiting, until you get a ticket.
          </li>
          <li>
            If you are a member of an organisation, its admins see your username and your role. If they invite you, they
            see the email address they entered for that.
          </li>
          <li>
            If you create an organisation, moderators see your name, username, email address and since when you have had
            an account, until they approve or refuse the organisation. The other admins of the organisation also see
            what you entered for the moderators.
          </li>
          <li>
            If an organisation sends a message to everyone who is going to a party, it only sees how many people get it,
            not who. If you send such a message yourself, it carries the name of the organisation. If the party is
            reported, moderators see the message and your username.
          </li>
          <li>
            We automatically compare names and texts with a list of words such as slurs and threats: your name and
            username, and what you write about an organisation or a party. If something is on the list, a moderator sees
            it. A message to visitors then waits until a moderator has checked it, and they also see your username. A
            person always decides, never the computer.
          </li>
          <li>Moderators read reports and see who sent them.</li>
          <li>
            If a moderator blocks your account, nobody can see your profile any more. An organisation still sees you on
            the guest list if you have a ticket.
          </li>
          <li>Whoever runs the site technically can access the database and the files.</li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          We only use one cookie to keep you signed in and one to remember the language you choose. There are no
          trackers, advertisements or third-party statistics.
        </p>
      </Section>

      <Section title="For how long?">
        <p>
          We keep your data for as long as your account exists, with a few exceptions. We delete an account whose email
          address has not been confirmed after 7 days. We delete notifications in the app after a year, and sign-ins and
          invitations to an organisation within a day after they expire. We delete an email as soon as it has been sent,
          or after a day if that does not work. If you delete your account, we delete your profile, photo, friends,
          tickets, places on waiting lists and sign-ins straight away. If your ticket had already been scanned, your
          place stays taken, without your name. A report you made remains, without your name, and so does what you
          decided as a moderator. A message you sent as an organiser also remains without your name, until the party or
          the organisation is deleted. If a moderator blocks your account, we keep your data, so that you cannot create
          a new account with the same address. If you want us to delete it, use the contact address above. An
          organisation you created that still has another admin remains too, without a link to you. If it is still
          waiting for approval, the text for the moderator remains as well. We delete that text as soon as a moderator
          approves the organisation. If a moderator refuses it, we delete the whole organisation straight away. We
          cannot delete a guest list that an organisation has already downloaded. Data can remain in backups for some
          time: <mark>[TO BE FILLED IN: how long backups are kept]</mark>.
        </p>
      </Section>

      <Section title="Younger than 18?">
        <p>
          That is why every profile is private by default. In Belgium you can consent to the use of your data on a site
          like this yourself from the age of 13. If you are younger, ask a parent or guardian for permission first.
        </p>
      </Section>

      <Section title="Your rights">
        <p>
          In your settings you can change and download your data and delete your account. To protect other people, the
          download does not include reports by others about you, nor who has blocked you. If you have a question about
          that, want to object, or cannot get something to work, use the contact address above. You can also file a
          complaint with the{" "}
          <a className="link" href="https://www.dataprotectionauthority.be">
            Belgian Data Protection Authority
          </a>
          .
        </p>
      </Section>
    </>
  );
}
