import {
    initializeTestEnvironment,
    assertSucceeds,
    assertFails
  } from "@firebase/rules-unit-testing";
  
  import {
    doc,
    getDoc,
    setDoc,
    updateDoc
  } from "firebase/firestore";
  
  import { readFileSync } from "node:fs";
  
  const env = await initializeTestEnvironment({
    projectId: "demo-trispa",
    firestore: {
      host: "127.0.0.1",
      port: 8085,
      rules: readFileSync("firestore.rules", "utf8")
    }
  });
  
  async function check(name, action) {
    await action();
    console.log("PASS:", name);
  }
  
  try {
    // Reset local demo data only
    await env.clearFirestore();
  
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
  
      await setDoc(doc(db, "users", "customer1"), {
        uid: "customer1",
        fullName: "Test Customer",
        email: "customer@example.com",
        loyaltyPoints: 50,
        preferredLanguage: "en",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
  
      await setDoc(doc(db, "orders", "order1"), {
        customerId: "customer1",
        branchId: "branch1",
        totalAmount: 500,
        paymentStatus: "pending",
        status: "Order Placed"
      });
  
      await setDoc(doc(db, "staffRoles", "kitchen1"), {
        uid: "kitchen1",
        email: "kitchen@example.com",
        role: "kitchen",
        branchId: "branch1",
        active: true
      });
    });
  
    const customer = env.authenticatedContext("customer1", {
      email: "customer@example.com",
      email_verified: true
    }).firestore();
  
    const outsider = env.authenticatedContext("customer2", {
      email: "other@example.com",
      email_verified: true
    }).firestore();
  
    const kitchen = env.authenticatedContext("kitchen1", {
      email: "kitchen@example.com",
      email_verified: true
    }).firestore();
  
    const guest = env.unauthenticatedContext().firestore();
  
    await check("Customer can read own order", () =>
      assertSucceeds(getDoc(doc(customer, "orders", "order1")))
    );
  
    await check("Anonymous order access blocked", () =>
      assertFails(getDoc(doc(guest, "orders", "order1")))
    );
  
    await check("Other customer order access blocked", () =>
      assertFails(getDoc(doc(outsider, "orders", "order1")))
    );
  
    await check("Fake order creation blocked", () =>
      assertFails(setDoc(doc(customer, "orders", "fake1"), {
        customerId: "customer1",
        branchId: "branch1",
        totalAmount: 1
      }))
    );
  
    await check("Price manipulation blocked", () =>
      assertFails(updateDoc(doc(customer, "orders", "order1"), {
        totalAmount: 1
      }))
    );
  
    await check("Fake payment status blocked", () =>
      assertFails(updateDoc(doc(customer, "orders", "order1"), {
        paymentStatus: "paid"
      }))
    );
  
    await check("Loyalty points manipulation blocked", () =>
      assertFails(updateDoc(doc(customer, "users", "customer1"), {
        loyaltyPoints: 999999
      }))
    );
  
    await check("Kitchen can read assigned branch order", () =>
      assertSucceeds(getDoc(doc(kitchen, "orders", "order1")))
    );
  
    await check("Kitchen cannot directly mark payment paid", () =>
      assertFails(updateDoc(doc(kitchen, "orders", "order1"), {
        paymentStatus: "paid"
      }))
    );
  
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
    
      await setDoc(doc(db, "orders", "order2"), {
        customerId: "customer2",
        branchId: "branch2",
        totalAmount: 700,
        paymentStatus: "pending",
        status: "Order Placed"
      });
    
      await setDoc(doc(db, "staffRoles", "owner1"), {
        uid: "owner1",
        email: "owner@example.com",
        role: "owner",
        branchId: "branch1",
        active: true
      });
    });
    
    const owner = env.authenticatedContext("owner1", {
      email: "owner@example.com",
      email_verified: true
    }).firestore();
    
    const unverified = env.authenticatedContext("kitchen1", {
      email: "kitchen@example.com",
      email_verified: false
    }).firestore();
    
    await check("Kitchen cross-branch access blocked", () =>
      assertFails(getDoc(doc(kitchen, "orders", "order2")))
    );
    
    await check("Owner can access multiple branches", () =>
      assertSucceeds(getDoc(doc(owner, "orders", "order2")))
    );
    
    await check("Unverified staff access blocked", () =>
      assertFails(getDoc(doc(unverified, "orders", "order1")))
    );
    
    await check("Customer cannot assign owner role", () =>
      assertFails(setDoc(doc(customer, "staffRoles", "customer1"), {
        uid: "customer1",
        email: "customer@example.com",
        name: "Test Customer",
        role: "owner",
        branchId: "branch1",
        active: true,
        updatedAt: new Date().toISOString()
      }))
    );
    
    await check("Owner cannot bypass backend order validation", () =>
      assertFails(updateDoc(doc(owner, "orders", "order1"), {
        totalAmount: 1
      }))
    );
    
    await check("Customer profile update permitted", () =>
      assertSucceeds(updateDoc(doc(customer, "users", "customer1"), {
        fullName: "Updated Customer"
      }))
    );
    
    console.log("\nALL 15 FIRESTORE SECURITY CHECKS PASSED");
  } finally {
    await env.cleanup();
  }