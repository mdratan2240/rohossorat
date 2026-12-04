# রহস্যরাত — Firebase Security Rules (পর্যালোচনার খসড়া)

এই ফাইলটি শুধু নিরাপত্তা নিয়মের প্রস্তাবিত খসড়া। এটি Firebase Console-এ নিজে থেকে কার্যকর হয় না। বর্তমান live rules না দেখে এগুলো প্রতিস্থাপন করবেন না; আগে বর্তমান নিয়মের backup নিন এবং project owner-এর অনুমোদন নিন।

## Firestore Rules

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      return request.auth != null
        && request.auth.uid == '8zuu9g56tkfFpLb9bQazq0ioFzn1';
    }

    match /stories/{storyId} {
      allow read: if isAdmin() || resource.data.published == true;
      allow create: if isAdmin()
        && request.resource.data.published is bool;
      allow update: if isAdmin();
      allow delete: if isAdmin();
    }

    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

## Firebase Storage Rules

```text
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function isAdmin() {
      return request.auth != null
        && request.auth.uid == '8zuu9g56tkfFpLb9bQazq0ioFzn1';
    }

    match /story-images/{userId}/{fileName} {
      allow read: if true;
      allow write: if isAdmin()
        && userId == request.auth.uid
        && request.resource.size < 5 * 1024 * 1024
        && request.resource.contentType.matches('image/(jpeg|png|webp)');
      allow delete: if isAdmin() && userId == request.auth.uid;
    }

    match /story-audio/{userId}/{fileName} {
      allow read: if true;
      allow write: if isAdmin()
        && userId == request.auth.uid
        && request.resource.size < 20 * 1024 * 1024
        && request.resource.contentType.matches('audio/.*');
      allow delete: if isAdmin() && userId == request.auth.uid;
    }

    match /story-subtitles/{userId}/{fileName} {
      allow read: if true;
      allow write: if isAdmin()
        && userId == request.auth.uid
        && request.resource.size < 2 * 1024 * 1024
        && request.resource.contentType == 'text/vtt';
      allow delete: if isAdmin() && userId == request.auth.uid;
    }

    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

## প্রয়োগের আগে যাচাই

- Admin UID সঠিক কি না Firebase Authentication থেকে মিলিয়ে নিতে হবে।
- বর্তমান Firestore ও Storage rules-এর backup নিতে হবে।
- Firebase Console-এর Rules Simulator দিয়ে unauthenticated visitor, admin, non-admin—তিন অবস্থায় read/write/delete পরীক্ষা করতে হবে।
- Storage upload বাস্তবে চালিয়ে image, audio এবং .vtt—তিন ধরনের ফাইল যাচাই করতে হবে।
- এই খসড়া rules প্রয়োগ করা হয়নি; অনুমতি ছাড়া কোনো Firebase বা production setting পরিবর্তন করা হবে না।
