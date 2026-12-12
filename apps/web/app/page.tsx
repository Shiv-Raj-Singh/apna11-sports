import messages from "../messages/en.json";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <h1 className="text-3xl font-bold text-green-800">{messages.home.heading}</h1>
      <p className="mt-3 max-w-sm text-gray-600">{messages.home.sub}</p>
      <p className="mt-6 rounded-full bg-green-50 px-4 py-2 text-sm text-green-700">
        {messages.home.status}
      </p>
    </main>
  );
}
